export function getGestureAxis(dx, dy, distance = 10, ratio = 1.35) {
  const horizontal = Math.abs(dx);
  const vertical = Math.abs(dy);

  if (horizontal >= distance && horizontal >= vertical * ratio) return 'x';
  if (vertical >= distance && vertical >= horizontal * ratio) return 'y';
  return null;
}
