"use client";

import { useEffect, useRef } from "react";
import type { InlineShortcutDefinitions, MathfieldElement, VirtualKeyboardLayout } from "mathlive";
import styles from "./equation-input.module.css";

const GREEK_LETTERS = [
  "alpha", "beta", "gamma", "delta", "epsilon", "eta", "theta", "kappa", "lambda", "mu",
  "nu", "pi", "rho", "sigma", "tau", "phi", "omega", "Delta", "Phi",
];

const greekLatex = (name: string) => (name === "epsilon" ? "\\varepsilon" : `\\${name}`);

const KEYBOARD_LAYOUTS: (VirtualKeyboardLayout | "alphabetic")[] = [
  {
    label: "123",
    rows: [
      ["7", "8", "9", "\\frac{#@}{#?}", "#@^{2}", "#@^{#?}", "\\sqrt{#0}", "(", ")", "[backspace]"],
      ["4", "5", "6", "\\times", "+", "-", "#@_{#?}", "#@_{\\perp}", "\\sin", "\\cos", "\\tan"],
      ["1", "2", "3", "0", ".", "=", "\\pi", "\\Delta", "[left]", "[right]"],
    ],
  },
  "alphabetic",
  {
    label: "αβγ",
    rows: [
      GREEK_LETTERS.slice(0, 10).map(greekLatex),
      [...GREEK_LETTERS.slice(10).map(greekLatex), "[backspace]"],
    ],
  },
];

const INLINE_SHORTCUTS: InlineShortcutDefinitions = Object.fromEntries([
  ...GREEK_LETTERS.map((name) => [name, greekLatex(name)]),
  ["sqrt", "\\sqrt{#?}"],
  ["sin", "\\sin"],
  ["cos", "\\cos"],
  ["tan", "\\tan"],
]);

const isLineBreak = (event: InputEvent) =>
  event.inputType === "insertLineBreak" || (!event.inputType && event.data === "insertLineBreak");

export function loadEquationEditor() {
  return import("mathlive");
}

export function EquationInput({ value, disabled, onChange }: {
  value: string;
  disabled: boolean;
  onChange: (latex: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<MathfieldElement | null>(null);
  const latest = useRef({ value, disabled, onChange });

  useEffect(() => {
    latest.current = { value, disabled, onChange };
    const field = fieldRef.current;
    if (!field) return;
    if (field.value !== value) field.value = value;
    field.disabled = disabled;
  });

  useEffect(() => {
    let field: MathfieldElement | null = null;
    let cancelled = false;
    void loadEquationEditor().then(({ MathfieldElement }) => {
      if (cancelled || !containerRef.current) return;
      MathfieldElement.fontsDirectory = null;
      MathfieldElement.soundsDirectory = null;
      window.mathVirtualKeyboard.layouts = KEYBOARD_LAYOUTS;
      const created = new MathfieldElement();
      created.className = styles.field;
      created.value = latest.current.value;
      created.disabled = latest.current.disabled;
      created.addEventListener("input", () => latest.current.onChange(created.value));
      created.addEventListener("beforeinput", (event) => {
        const form = created.closest("form");
        if (!form || !isLineBreak(event)) return;
        event.preventDefault();
        form.requestSubmit();
      });
      created.addEventListener("mount", () => {
        created.menuItems = [];
        created.inlineShortcuts = INLINE_SHORTCUTS;
      });
      containerRef.current.append(created);
      field = created;
      fieldRef.current = created;
    });
    return () => {
      cancelled = true;
      field?.remove();
      fieldRef.current = null;
    };
  }, []);

  const toggleKeyboard = () => {
    const field = fieldRef.current;
    if (!field) return;
    if (window.mathVirtualKeyboard.visible) {
      window.mathVirtualKeyboard.hide();
    } else {
      field.focus();
      window.mathVirtualKeyboard.show();
    }
  };

  return (
    <div className={styles.row}>
      <div ref={containerRef} className={styles.fieldContainer} />
      <button
        type="button"
        className={styles.symbolsButton}
        aria-label="Math symbols keyboard"
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={toggleKeyboard}
      >
        <span className={styles.greek}>αβ</span>
        <span className={styles.root}>√</span>
      </button>
    </div>
  );
}
