import { locale, t } from "@/lib/i18n";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createPeer, extractPeerIdFromQr } from "@/lib/peer";
import { useSettings } from "@/lib/settings";
import {
  isDeviceInfo,
  peerOptions,
  createMergedSnapshot,
  createSyncSnapshot,
  replaceDatabase,
  sendSyncPacket,
  SyncPacketAssembler,
  type SyncDeviceInfo,
} from "@/lib/sync-p2p";
import {
  applySyncChange,
  continuousSyncService,
  installSyncHooks,
  serializeSyncChange,
} from "@/lib/sync-service";
import {
  Camera,
  CameraOff,
  Copy,
  LoaderCircle,
  Radio,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
type Role = "host" | "join";
export function SyncModal() {
  const settings = useSettings();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState("host");
  const [strategy, setStrategy] = useState("merge");
  const [joinCode, setJoinCode] = useState("");
  const [hostCode, setHostCode] = useState("");
  const [working, setWorking] = useState(false);
  const [connected, setConnected] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scannerError, setScannerError] = useState("");
  const videoRef = useRef<any>(null);
  const peerRef = useRef<any>(null);
  const connections = useRef(new Set());
  const assembler = useRef(new SyncPacketAssembler());
  const localDevice = {
    id: settings.deviceId,
    name: settings.deviceName,
    peerId: settings.peerId,
  };
  useEffect(() => {
    if (open) continuousSyncService.pause();
    else continuousSyncService.resume();
  }, [open]);
  useEffect(() => {
    installSyncHooks();
    const onLocalChange = (event) => {
      const change = event.detail;
      if (!change || change.type !== "change") return;
      serializeSyncChange(change)
        .then(async (packet) => {
          for (const connection of connections.current)
            // @ts-expect-error types lost in the 1.5.0 recovery
            if (connection.open) await sendSyncPacket(connection, packet);
        })
        .catch((error) =>
          toast.error(error instanceof Error ? error.message : t("Could not sync the change")),
        );
    };
    window.addEventListener("meld:local-sync-change", onLocalChange);
    return () => {
      window.removeEventListener("meld:local-sync-change", onLocalChange);
      continuousSyncService.resume();
    };
  }, []);
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("meld-peer");
    if (code) {
      setRole("join");
      setJoinCode(extractPeerIdFromQr(code) ?? code);
      setOpen(true);
    }
  }, []);
  useEffect(() => {
    if (!open || !scanning || role !== "join") return;
    let active = true;
    let stream: any = null;
    let timeout: any = null;
    const video = videoRef.current;
    // @ts-expect-error types lost in the 1.5.0 recovery
    const Detector = window.BarcodeDetector;
    const stopWithError = (message) => {
      if (!active) return;
      setScannerError(message);
      setScanning(false);
    };
    if (!Detector)
      stopWithError(t("QR scanning is not available in this browser. Enter the code manually."));
    else if (!navigator.mediaDevices?.getUserMedia)
      stopWithError(t("This device does not let Meld use the camera."));
    else if (!video) stopWithError(t("Could not start the camera preview."));
    else
      (async () => {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: {
                ideal: "environment",
              },
            },
          });
          if (!active) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          video.srcObject = stream;
          await video.play();
          const detector = new Detector({
            formats: ["qr_code"],
          });
          const detect = async () => {
            if (!active) return;
            try {
              const results = await detector.detect(video);
              for (const result of results) {
                const peerId = extractPeerIdFromQr(result.rawValue);
                if (!peerId) continue;
                setJoinCode(peerId);
                setScannerError("");
                setScanning(false);
                toast.success(t("QR code read"));
                return;
              }
            } catch {
              stopWithError(
                t("Could not read the QR code. Make sure it is in focus and try again."),
              );
              return;
            }
            if (active) timeout = setTimeout(() => void detect(), 180);
          };
          detect();
        } catch (error) {
          const message =
            error instanceof DOMException && error.name === "NotAllowedError"
              ? t("Allow camera access to scan the QR code.")
              : t("Could not open the camera. Make sure it is available and try again.");
          stopWithError(message);
        }
      })();
    return () => {
      active = false;
      if (timeout) clearTimeout(timeout);
      stream?.getTracks().forEach((track) => track.stop());
      if (video) video.srcObject = null;
    };
  }, [open, role, scanning]);
  const remember = (device) => {
    if (device.id === settings.deviceId) return;
    const record = {
      ...device,
      lastSyncedAt: Date.now(),
    };
    settings.saveLinkedDevice(record);
  };
  const handlePacket = async (connection, packet, packetRole) => {
    if (packet.type === "change") {
      await applySyncChange(packet);
      return;
    }
    if (packet.type === "hello" && packetRole === "host") {
      if (!isDeviceInfo(packet.device)) throw new Error(t("The sending device is not recognized."));
      const remote = packet.device;
      remember(remote);
      const selectedStrategy = packet.strategy;
      if (!["copy", "overwrite", "merge"].includes(selectedStrategy))
        throw new Error(t("The sync strategy is not valid."));
      if (selectedStrategy === "overwrite") {
        if (!packet.snapshot) throw new Error(t("The device did not send its local copy."));
        await replaceDatabase(packet.snapshot);
        await sendSyncPacket(connection, {
          type: "done",
          device: localDevice,
        });
        toast.success(t("Data updated from {0}", remote.name));
        return;
      }
      const snapshot =
        selectedStrategy === "merge"
          ? await createMergedSnapshot(packet.snapshot)
          : await createSyncSnapshot();
      if (selectedStrategy === "merge") await replaceDatabase(snapshot);
      await sendSyncPacket(connection, {
        type: "sync",
        device: localDevice,
        snapshot,
      });
      return;
    }
    if (packet.type === "sync" && packetRole === "join") {
      if (!isDeviceInfo(packet.device)) throw new Error(t("The linked device is not recognized."));
      const snapshot = packet.snapshot;
      await replaceDatabase(snapshot);
      remember(packet.device);
      await sendSyncPacket(connection, {
        type: "done",
        device: localDevice,
      });
      setConnected(true);
      setWorking(false);
      toast.success(strategy === "copy" ? t("Copy received") : t("Devices synced"));
      return;
    }
    if (packet.type === "done") {
      if (!isDeviceInfo(packet.device)) throw new Error(t("The linked device is not recognized."));
      remember(packet.device);
      setConnected(true);
      setWorking(false);
      toast.success(t("Sync completed"));
      return;
    }
    throw new Error(t("An unexpected response was received during sync."));
  };
  const bindConnection = (connection, packetRole) => {
    connections.current.add(connection);
    connection.on("open", () => {
      setConnected(true);
      setWorking(false);
      if (packetRole === "join")
        (async () => {
          const snapshot = strategy === "copy" ? undefined : await createSyncSnapshot();
          await sendSyncPacket(connection, {
            type: "hello",
            // @ts-expect-error types lost in the 1.5.0 recovery
            strategy,
            device: localDevice,
            ...(snapshot
              ? {
                  snapshot,
                }
              : {}),
          });
        })().catch((error) =>
          toast.error(error instanceof Error ? error.message : t("Could not start the sync")),
        );
    });
    connection.on("data", (data) => {
      try {
        const packet = assembler.current.add(data);
        if (packet)
          handlePacket(connection, packet, packetRole).catch((error) => {
            toast.error(error instanceof Error ? error.message : t("Could not sync"));
            setWorking(false);
          });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("Invalid information was received"));
        setWorking(false);
      }
    });
    connection.on("error", (error) => {
      toast.error(t("P2P connection error: {0}", error.message));
      setWorking(false);
    });
    connection.on("close", () => {
      connections.current.delete(connection);
      setConnected(false);
    });
  };
  const startHost = async () => {
    peerRef.current?.destroy();
    setHostCode("");
    setWorking(true);
    setConnected(false);
    try {
      const peer = await createPeer(settings.peerId, peerOptions);
      peerRef.current = peer;
      peer.on("open", (id) => {
        setHostCode(id);
        setWorking(false);
        toast.success(t("P2P session ready to link"));
      });
      peer.on("connection", (connection) => bindConnection(connection, "host"));
      peer.on("error", (error) => {
        setWorking(false);
        toast.error(
          error.type === "unavailable-id"
            ? t("This ID is already connected elsewhere. Close the other session and try again.")
            : t("Could not start the connection: {0}", error.message),
        );
      });
    } catch (error) {
      setWorking(false);
      toast.error(error instanceof Error ? error.message : t("Could not start the connection."));
    }
  };
  const startJoin = async () => {
    const code = extractPeerIdFromQr(joinCode);
    if (!code) {
      toast.error(t("Enter a valid device code."));
      return;
    }
    setWorking(true);
    setConnected(false);
    try {
      const peer = await createPeer(peerOptions);
      peerRef.current = peer;
      peer.on("open", () => {
        const connection = peer.connect(code, {
          reliable: true,
        });
        bindConnection(connection, "join");
      });
      peer.on("error", (error) => {
        setWorking(false);
        toast.error(t("Could not connect: {0}", error.message));
      });
    } catch (error) {
      setWorking(false);
      toast.error(error instanceof Error ? error.message : t("Could not connect."));
    }
  };
  const close = () => {
    setScanning(false);
    // @ts-expect-error types lost in the 1.5.0 recovery
    for (const connection of connections.current) connection.close();
    connections.current.clear();
    peerRef.current?.destroy();
    peerRef.current = null;
    setHostCode("");
    setConnected(false);
    setWorking(false);
    setOpen(false);
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(hostCode);
      toast.success(t("Sync ID copied"));
    } catch {
      toast.error(t("Could not copy the link"));
    }
  };
  const connectLinkedDevice = (device) => {
    setRole("join");
    setStrategy("merge");
    setJoinCode(device.peerId);
    setOpen(true);
    window.setTimeout(() => {
      (async () => {
        setWorking(true);
        try {
          const peer = await createPeer(peerOptions);
          peerRef.current = peer;
          peer.on("open", () =>
            bindConnection(
              peer.connect(device.peerId, {
                reliable: true,
              }),
              "join",
            ),
          );
          peer.on("error", (error) => {
            setWorking(false);
            toast.error(t("Could not connect: {0}", error.message));
          });
        } catch (error) {
          setWorking(false);
          toast.error(error instanceof Error ? error.message : t("Could not connect."));
        }
      })();
    }, 100);
  };
  return (
    <>
      <div className="p-3 sm:p-4">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
              <Radio className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{t("Sync your devices")}</h3>
                <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                  {settings.linkedDevices.length === 1
                    ? t("1 linked device")
                    : t("{0} linked devices", settings.linkedDevices.length)}
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                {t(
                  "Link your phone or laptop once. After that, changes sync automatically whenever the devices are connected; you can also force a manual sync.",
                )}
              </p>
              <div className="mt-3 flex max-w-3xl items-start gap-2 rounded-2xl bg-primary/5 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>
                  {t(
                    "Your data is not stored on servers: once connected, it is transferred encrypted directly between your devices.",
                  )}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setRole("host");
              setOpen(true);
            }}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <Smartphone className="h-4 w-4" />
            {t("Open sync menu")}
          </button>
        </div>
      </div>
      {settings.linkedDevices.length > 0 && (
        <div className="space-y-1 border-t border-border/60 px-2 pb-2 pt-1">
          <h3 className="px-3 pt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t("Linked devices")}
          </h3>
          {settings.linkedDevices.map((device) => (
            <div
              key={device.id}
              className="flex flex-col gap-3 rounded-2xl px-3 py-2.5 sm:flex-row sm:items-center"
            >
              <Smartphone className="h-4 w-4 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{device.name}</div>
                <div className="text-xs text-muted-foreground">
                  {`${t("Last sync:")} `}
                  {new Date(device.lastSyncedAt).toLocaleString(locale)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => connectLinkedDevice(device)}
                className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium"
              >
                {t("Sync now")}
              </button>
              <button
                type="button"
                aria-label={t("Unlink {0}", device.name)}
                onClick={() => settings.removeLinkedDevice(device.id)}
                className="p-1 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={(value) => (value ? setOpen(true) : close())}>
        <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto rounded-3xl border-border/70 bg-background/90 backdrop-blur-2xl">
          <DialogTitle className="pr-8 text-2xl">{t("Sync devices")}</DialogTitle>
          <DialogDescription>
            {t("Direct linking over an encrypted WebRTC connection.")}
          </DialogDescription>
          <div className="grid gap-6 py-2 md:grid-cols-[1fr_0.9fr]">
            <div className="space-y-4">
              <label className="block text-sm font-medium">
                {t("Name of this device")}
                <input
                  value={settings.deviceName}
                  maxLength={40}
                  onChange={(event) => settings.setDeviceName(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-2xl bg-muted px-3 outline-none"
                />
              </label>
              <div className="space-y-3">
                {[
                  t("Open Meld on both devices and connect them to the internet."),
                  t(
                    "On the host device, show the QR code; on the new one, scan it or copy the code.",
                  ),
                  t("Choose whether to copy, overwrite the sender or merge the data."),
                ].map((step, index) => (
                  <div key={step} className="flex items-start gap-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-bold text-primary">
                      {index + 1}
                    </span>
                    <p className="pt-1 text-sm text-muted-foreground">{step}</p>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRole("host");
                    setScanning(false);
                  }}
                  className={`h-10 flex-1 rounded-full text-sm font-medium ${role === "host" ? "bg-primary text-primary-foreground" : "bg-muted"}`}
                >
                  {t("Host")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRole("join");
                    setScanning(false);
                  }}
                  className={`h-10 flex-1 rounded-full text-sm font-medium ${role === "join" ? "bg-primary text-primary-foreground" : "bg-muted"}`}
                >
                  {t("Join")}
                </button>
              </div>
              {role === "host" ? (
                <button
                  type="button"
                  disabled={working}
                  onClick={startHost}
                  className="h-10 w-full rounded-full bg-muted text-sm font-semibold disabled:opacity-50"
                >
                  {working
                    ? t("Connecting…")
                    : hostCode
                      ? t("Show code again")
                      : t("Generate linking code")}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setScannerError("");
                      setScanning((value) => !value);
                    }}
                    className="glass inline-flex h-10 w-full items-center justify-center gap-2 rounded-full text-sm font-medium"
                  >
                    {scanning ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
                    {scanning ? t("Close scanner") : t("Scan QR code")}
                  </button>
                  {scanning && (
                    <div className="overflow-hidden rounded-2xl border border-white/10 bg-black">
                      <video
                        ref={videoRef}
                        autoPlay
                        muted
                        playsInline
                        className="aspect-video w-full object-cover"
                      />
                      <p className="flex items-center justify-center gap-2 px-3 py-2 text-xs text-white/80">
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        {t("Point the camera at the host device's QR code")}
                      </p>
                    </div>
                  )}
                  {scannerError && (
                    <p
                      role="status"
                      className="flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive"
                    >
                      <CameraOff className="mt-0.5 h-4 w-4 shrink-0" />
                      {scannerError}
                    </p>
                  )}
                  <label className="block text-sm font-medium">
                    {t("Host code or link")}
                    <input
                      value={joinCode}
                      onChange={(event) => setJoinCode(event.target.value)}
                      placeholder={t("ID or invitation link")}
                      className="mt-1.5 h-10 w-full rounded-2xl bg-muted px-3 font-mono text-sm outline-none"
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    {t("Sync strategy")}
                    <Select
                      value={strategy}
                      onValueChange={(value) => {
                        if (value === "copy" || value === "overwrite" || value === "merge")
                          setStrategy(value);
                      }}
                    >
                      <SelectTrigger className="glass mt-1.5 h-10 rounded-2xl border-0 bg-muted">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="glass glass-solid glass-refract rounded-2xl border-border">
                        <SelectItem value="copy">
                          {t("Copy data from the sending device")}
                        </SelectItem>
                        <SelectItem value="overwrite">
                          {t("Overwrite data on the sending device")}
                        </SelectItem>
                        <SelectItem value="merge">{t("Merge both devices")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </label>
                  <button
                    type="button"
                    disabled={working || !joinCode.trim()}
                    onClick={startJoin}
                    className="h-10 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    {working ? t("Syncing…") : t("Connect and sync")}
                  </button>
                </>
              )}
              {connected && (
                <p className="text-sm font-medium text-emerald-500">
                  {t("P2P connection active.")}
                </p>
              )}
            </div>
            <div className="flex flex-col items-center justify-center rounded-3xl bg-muted/50 p-5 text-center">
              {role === "host" && hostCode ? (
                <>
                  <QRCodeSVG value={hostCode} size={192} level="M" includeMargin />
                  <p className="mt-3 text-xs text-muted-foreground">
                    {t("Scan the QR code or share the code")}
                  </p>
                  <code className="mt-2 break-all rounded-xl bg-background/70 px-3 py-2 text-sm">
                    {hostCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyLink()}
                    className="mt-3 inline-flex h-9 items-center gap-2 rounded-full bg-background px-4 text-sm"
                  >
                    <Copy className="h-4 w-4" />
                    {t("Copy ID manually")}
                  </button>
                </>
              ) : (
                <div className="max-w-xs text-sm text-muted-foreground">
                  {role === "host"
                    ? t("Generate a code to show the linking QR here.")
                    : t("Scan the QR code with the button on the left or enter the code manually.")}
                </div>
              )}
            </div>
          </div>
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3 text-xs leading-relaxed text-muted-foreground">
            <strong className="text-foreground">
              {t(
                "An internet connection is required to connect both devices. No data goes through any server: it travels directly from device to device, encrypted (peer-to-peer).",
              )}
            </strong>
            <p className="mt-1">
              {t(
                "The signaling service only exchanges temporary connection information; the STUN network can see public IP addresses. Content is sent over an encrypted WebRTC channel and is not stored on those services.",
              )}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
