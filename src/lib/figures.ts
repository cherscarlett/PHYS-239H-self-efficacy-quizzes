export const figureIds = ["ball-on-rod"] as const;

export type FigureId = (typeof figureIds)[number];
