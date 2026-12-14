import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { NUMBER_TWEEN } from "../lib/motion";

interface AnimatedNumberProps {
  value: number;
  /** Turns the (rounded) number into text, e.g. `formatMinutesBrief`. Defaults to `String`. */
  format?: (value: number) => string;
  className?: string;
}

const defaultFormat = (value: number): string => String(value);

/**
 * Number that counts from its previous value to the new one when it changes.
 * The first render shows the value as is (no count-up on mount or screen switch),
 * so it only moves when something the user did changed it. Screen readers get the
 * final value only; reduced motion jumps straight to it.
 */
export function AnimatedNumber({ value, format = defaultFormat, className }: AnimatedNumberProps) {
  const textRef = useRef<HTMLSpanElement>(null);
  const shownRef = useRef(value);
  const formatRef = useRef(format);
  formatRef.current = format;
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const node = textRef.current;
    const from = shownRef.current;
    if (!node) return;
    if (reduceMotion || from === value) {
      shownRef.current = value;
      node.textContent = formatRef.current(value);
      return;
    }
    const controls = animate(from, value, {
      ...NUMBER_TWEEN,
      onUpdate: (latest) => {
        const rounded = Math.round(latest);
        shownRef.current = rounded;
        node.textContent = formatRef.current(rounded);
      },
      onComplete: () => {
        shownRef.current = value;
      },
    });
    return () => controls.stop();
  }, [value, reduceMotion]);

  const finalText = format(value);
  return (
    <span className={className}>
      <span ref={textRef} aria-hidden="true" className="tabular-nums">
        {format(shownRef.current)}
      </span>
      <span className="sr-only">{finalText}</span>
    </span>
  );
}
