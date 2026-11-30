/** What the camera reports about zoom, in its own units. */
export type ZoomRange = {
  /** The camera's current zoom value. */
  zoom: number;
  /** The same zoom as people read it: 1 is the main lens. */
  displayZoom: number;
  minZoom: number;
  maxZoom: number;
  /** Camera zoom values where the phone changes lens. */
  lensSwitchFactors: number[];
};

export type ZoomLevel = {
  /** As people read it, such as 0.5, 1 or 2. */
  display: number;
  /** The camera zoom value to ask for. */
  zoom: number;
};

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * The zoom buttons for this phone, like the phone's own camera: the wide lens
 * when there is one, 1, 2, and any longer lens.
 */
export function zoomLevels(range: ZoomRange): ZoomLevel[] {
  // How many camera units make "1×". On a phone with a wide lens the camera's 1 is that lens.
  const unit = range.displayZoom > 0 ? range.zoom / range.displayZoom : 1;
  const widest = round(range.minZoom / unit);
  const longest = range.maxZoom / unit;
  const lenses = range.lensSwitchFactors.map((factor) => round(factor / unit));

  const displays = [...(widest < 1 ? [widest] : []), 1, 2, ...lenses.filter((lens) => lens > 2)];

  return [...new Set(displays)]
    .filter((display) => display <= longest)
    .sort((a, b) => a - b)
    .map((display) => ({ display, zoom: display * unit }));
}

/** The level a zoom is on or just past, so one button is always lit. */
export function activeLevel(levels: ZoomLevel[], displayZoom: number): ZoomLevel | undefined {
  return levels.findLast((level) => displayZoom >= level.display - 0.05) ?? levels[0];
}

/** "1", ".5" or "3.4", the way a phone camera writes zoom. */
export function zoomLabel(display: number): string {
  const text = String(round(display));

  return text.startsWith('0.') ? text.slice(1) : text;
}
