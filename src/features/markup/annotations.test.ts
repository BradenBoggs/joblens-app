import {
  type Annotation,
  annotationAt,
  copyAnnotation,
  dragHandle,
  isUsable,
  moveAnnotation,
  thinPath,
} from './annotations';

const base = { color: '#dc2626', stroke_width: 0.005 };
const box: Annotation = {
  ...base,
  id: 'box',
  type: 'rectangle',
  x: 0.2,
  y: 0.2,
  width: 0.3,
  height: 0.2,
};
const arrow: Annotation = { ...base, id: 'arrow', type: 'arrow', points: [0.1, 0.1, 0.5, 0.5] };

describe('markup marks', () => {
  it('keeps a moved mark on the photo', () => {
    expect(moveAnnotation(box, 0.9, -0.9)).toMatchObject({ x: 0.7, y: 0 });
    expect(moveAnnotation(arrow, -0.5, 0)).toMatchObject({ points: [0, 0.1, 0.4, 0.5] });
  });

  it('resizes a box from the corner across from the handle', () => {
    expect(dragHandle(box, 'top-left', { x: 0.1, y: 0.1 }, 1)).toMatchObject({
      x: 0.1,
      y: 0.1,
      width: expect.closeTo(0.4),
      height: expect.closeTo(0.3),
    });
    // Dragged past the other side, it flips instead of going negative.
    expect(dragHandle(box, 'bottom-right', { x: 0.1, y: 0.1 }, 1)).toMatchObject({
      x: 0.1,
      y: 0.1,
      width: expect.closeTo(0.1),
      height: expect.closeTo(0.1),
    });
  });

  it('re-aims an arrow by either end', () => {
    expect(dragHandle(arrow, 'end', { x: 0.9, y: 1.4 }, 1)).toMatchObject({
      points: [0.1, 0.1, 0.9, 1],
    });
  });

  it('picks the topmost mark near a touch, and boxes by their outline', () => {
    const marks = [box, arrow];
    expect(annotationAt(marks, { x: 0.3, y: 0.3 }, 1, 0.01)?.id).toBe('arrow');
    expect(annotationAt(marks, { x: 0.2, y: 0.35 }, 1, 0.01)?.id).toBe('box');
    expect(annotationAt(marks, { x: 0.4, y: 0.25 }, 1, 0.01)).toBeUndefined();
  });

  it('copies a mark beside the original with a new id', () => {
    expect(copyAnnotation(box, 'copy')).toMatchObject({ id: 'copy', x: 0.23, y: 0.23 });
  });

  it('drops taps and empty labels, and thins long drawings', () => {
    expect(isUsable({ ...arrow, points: [0.1, 0.1, 0.1, 0.1] })).toBe(false);
    expect(
      isUsable({ ...base, id: 't', type: 'text', x: 0, y: 0, text: '  ', font_size: 0.04 }),
    ).toBe(false);
    const points = Array.from({ length: 3000 }, (_, index) => [index / 3000, 0.5]).flat();
    const thinned = thinPath(points);
    expect(thinned.length).toBeLessThanOrEqual(4000);
    expect(thinned.slice(0, 2)).toEqual([0, 0.5]);
    expect(thinned.slice(-2)).toEqual(points.slice(-2));
  });
});
