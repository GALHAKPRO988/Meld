import { t } from "@/lib/i18n";
import { AccessList } from "@/components/AccessList";
import { GlassDropdown, GlassPill } from "@/components/glass/Glass";
import { WrenchIcon } from "@/components/icons";
import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
export function AccessSelector({ placement }: { placement: "top" | "bottom" }) {
  const anchorRef = useRef<any>(null);
  const [open, setOpen] = useState(false);
  return (
    <div ref={anchorRef} className="relative">
      <GlassPill
        aria-label={t("AI access")}
        aria-expanded={open}
        active={open}
        onClick={() => setOpen((o) => !o)}
        className="pl-2.5"
      >
        <span className="grid h-7 w-7 place-items-center">
          <WrenchIcon size={22} />
        </span>
        <motion.span
          animate={{
            rotate: open ? 180 : 0,
          }}
        >
          <ChevronDown className="h-5 w-5" strokeWidth={1.8} />
        </motion.span>
      </GlassPill>
      <GlassDropdown
        open={open}
        onClose={() => setOpen(false)}
        placement={placement}
        align="center"
        anchorRef={anchorRef}
        className="w-[min(320px,calc(100vw-32px))]"
      >
        <p className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {t("AI access")}
        </p>
        <AccessList />
      </GlassDropdown>
    </div>
  );
}
