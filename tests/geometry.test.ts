import { describe, it, expect } from 'vitest';
import { polygonArea, edgeLengths, fromLengths, rectPlot, setEdgeLength, nearestEdge, pointInPolygon, rectCorners } from '../src/core/geometry';

describe('geometry', () => {
  it('area of a 30 x 20 plot is 600', () => {
    expect(polygonArea(rectPlot(30, 20))).toBe(600);
  });
  it('lengths and right angles close into a rectangle', () => {
    const { pts, gap } = fromLengths([30, 20, 30, 20]);
    expect(pts).toHaveLength(4);
    expect(gap).toBeLessThan(0.001);
    expect(edgeLengths(pts).map((v) => +v.toFixed(3))).toEqual([30, 20, 30, 20]);
    expect(polygonArea(pts)).toBeCloseTo(600, 3);
  });
  it('reports a gap when the sides do not close', () => {
    expect(fromLengths([30, 20, 25, 20]).gap).toBeCloseTo(5, 3);
  });
  it('odd angles are honoured', () => {
    const { pts, gap } = fromLengths([10, 10, 10], [60, 60, 60]);
    expect(gap).toBeLessThan(0.001);
    expect(polygonArea(pts)).toBeCloseTo((Math.sqrt(3) / 4) * 100, 2);
  });
  it('setting a side length moves only the next corner', () => {
    const p = setEdgeLength(rectPlot(30, 20), 1, 25);
    expect(edgeLengths(p)[1]).toBeCloseTo(25, 3);
    expect(p[0]).toEqual({ x: 0, y: 0 });
    expect(p[1]).toEqual({ x: 30, y: 0 });
  });
  it('finds the nearest side and inside points', () => {
    const plot = rectPlot(30, 20);
    expect(nearestEdge(plot, { x: 15, y: 19 }).i).toBe(2);
    expect(pointInPolygon({ x: 5, y: 5 }, plot)).toBe(true);
    expect(pointInPolygon({ x: 35, y: 5 }, plot)).toBe(false);
  });
  it('rotated rectangle corners keep their size', () => {
    const c = rectCorners(0, 0, 10, 4, 90);
    expect(Math.abs(c[0].x - 2)).toBeLessThan(1e-9);
    expect(Math.abs(c[0].y + 5)).toBeLessThan(1e-9);
  });
});
