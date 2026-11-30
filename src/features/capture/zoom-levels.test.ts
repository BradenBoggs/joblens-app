import { activeLevel, zoomLabel, zoomLevels } from './zoom-levels';

describe('zoomLevels', () => {
  it('offers the wide lens, 1, 2 and the long lens on a three-lens phone', () => {
    // The camera's own 1 is the wide lens, which people read as 0.5.
    const levels = zoomLevels({
      zoom: 2,
      displayZoom: 1,
      minZoom: 1,
      maxZoom: 30,
      lensSwitchFactors: [2, 6],
    });

    expect(levels).toEqual([
      { display: 0.5, zoom: 1 },
      { display: 1, zoom: 2 },
      { display: 2, zoom: 4 },
      { display: 3, zoom: 6 },
    ]);
  });

  it('offers only what a one-lens phone can do', () => {
    const levels = zoomLevels({
      zoom: 1,
      displayZoom: 1,
      minZoom: 1,
      maxZoom: 1.5,
      lensSwitchFactors: [],
    });

    expect(levels).toEqual([{ display: 1, zoom: 1 }]);
  });
});

describe('activeLevel', () => {
  const levels = [
    { display: 0.5, zoom: 1 },
    { display: 1, zoom: 2 },
    { display: 2, zoom: 4 },
  ];

  it('lights the level the zoom is on or just past', () => {
    expect(activeLevel(levels, 0.7)?.display).toBe(0.5);
    expect(activeLevel(levels, 1)?.display).toBe(1);
    expect(activeLevel(levels, 3.4)?.display).toBe(2);
  });
});

describe('zoomLabel', () => {
  it('writes zoom the way a phone camera does', () => {
    expect(zoomLabel(0.5)).toBe('.5');
    expect(zoomLabel(1)).toBe('1');
    expect(zoomLabel(3.44)).toBe('3.4');
  });
});
