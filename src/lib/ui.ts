import { create } from "zustand";
import type { ItemRef } from "@/lib/db";

interface Question {
  title: string;
  text?: string;
  /** Text of the button that accepts. */
  action: string;
  danger?: boolean;
  /** With it, the question asks for a text. */
  placeholder?: string;
}

/** State of the interface that is not saved. */
interface UiState {
  chatOpen: boolean;
  setChatOpen: (chatOpen: boolean) => void;
  addingTask: boolean;
  setAddingTask: (addingTask: boolean) => void;
  /** The page, schedule or board on screen, so that the AI chat knows what "this" is. */
  openItem: ItemRef | null;
  setOpenItem: (openItem: ItemRef | null) => void;
  question: Question | null;
  answer: (value: string | null) => void;
}

export const useUi = create<UiState>((set) => ({
  chatOpen: false,
  setChatOpen: (chatOpen) => set({ chatOpen }),
  addingTask: false,
  setAddingTask: (addingTask) => set({ addingTask }),
  openItem: null,
  setOpenItem: (openItem) => set({ openItem }),
  question: null,
  answer: () => {},
}));

/** Asks in a sheet of Meld. Answers the text written ("" if it only confirms), or null if cancelled. */
export function ask(question: Question): Promise<string | null> {
  useUi.getState().answer(null);
  return new Promise((resolve) =>
    useUi.setState({
      question,
      answer: (value) => {
        useUi.setState({ question: null, answer: () => {} });
        resolve(value);
      },
    }),
  );
}
