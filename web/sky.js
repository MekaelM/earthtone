// Where the Sun really is right now, as the point on the Earth it stands directly above.
// Short formula from the Astronomical Almanac, good to a small fraction of a degree.
const RAD = Math.PI / 180, sin = (d) => Math.sin(d * RAD), cos = (d) => Math.cos(d * RAD);

function above(lon, days) {
  const tilt = 23.439;
  const x = cos(lon), y = cos(tilt) * sin(lon), z = sin(tilt) * sin(lon);
  const turned = 280.46062 + 360.98564737 * days; // how far the Earth has rotated
  return { lat: Math.asin(z) / RAD, lng: ((Math.atan2(y, x) / RAD - turned) % 360 + 540) % 360 - 180 };
}

export function skyAt(ms) {
  const d = ms / 86400_000 - 10957.5; // days since noon on 1 January 2000
  const g = 357.529 + 0.98560028 * d;
  return { sun: above(280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g), d) };
}
