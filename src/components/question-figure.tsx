import type { ReactElement } from "react";
import type { FigureId } from "@/lib/figures";
import styles from "./question-figure.module.css";

function BallOnRod() {
  const center = 110;
  const radius = 100;
  const arcRadius = 24;
  const angle = (20 * Math.PI) / 180;
  const along = (distance: number, theta: number) =>
    [center - distance * Math.cos(theta), center - distance * Math.sin(theta)] as const;
  const [ballX, ballY] = along(radius, angle);
  const [arcEndX, arcEndY] = along(arcRadius, angle);
  const [middleX, middleY] = along(radius / 2, angle);
  return (
    <svg
      className={styles.figure}
      width={320}
      height={320}
      viewBox="0 0 220 220"
      role="img"
      aria-label="A ball on the end of a 0.6 m rod that pivots at the center of a vertical circle. The ball is on the left side of the circle, with the rod 20° above the horizontal."
    >
      <g fill="none" stroke="currentColor">
        <circle cx={center} cy={center} r={radius} strokeWidth={1} />
        <line x1={center} y1={center} x2={center - radius / 2} y2={center} strokeWidth={0.75} />
        <path d={`M ${center - arcRadius} ${center} A ${arcRadius} ${arcRadius} 0 0 1 ${arcEndX} ${arcEndY}`} strokeWidth={0.75} />
        <line x1={center} y1={center} x2={ballX} y2={ballY} strokeWidth={2.5} />
        <circle className={styles.ball} cx={ballX} cy={ballY} r={4.5} strokeWidth={2} />
      </g>
      <g className={styles.label} fill="currentColor" fontSize={10}>
        <text x={middleX} y={middleY - 6} textAnchor="middle">0.6{" "}m</text>
        <text x={center - arcRadius - 4} y={center - 1.5} textAnchor="end">20°</text>
      </g>
    </svg>
  );
}

const figures: Record<FigureId, () => ReactElement> = {
  "ball-on-rod": BallOnRod,
};

export function QuestionFigure({ id }: { id: FigureId }) {
  const Figure = figures[id];
  return (
    <figure className={styles.container}>
      <Figure />
    </figure>
  );
}
