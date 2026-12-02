// Merges tracking data from this device (L) and the cloud (R).
// Each day has a last-changed time. The newer side wins for that day.
// If the times are equal (or missing), a prayer ticked on either side stays ticked.
export function mergeAll(L, R) {
  R = R || { track: {}, trackTs: {}, qaza: {}, qazaTs: 0 };
  const track = {}, trackTs = {};
  new Set([...Object.keys(L.track), ...Object.keys(R.track)]).forEach(d => {
    const a = L.track[d], b = R.track[d], at = L.trackTs[d] || 0, bt = R.trackTs[d] || 0;
    let v, t;
    if (!a) { v = b; t = bt; }
    else if (!b) { v = a; t = at; }
    else if (at > bt) { v = a; t = at; }
    else if (bt > at) { v = b; t = bt; }
    else { v = Object.assign({}, b, a); Object.keys(v).forEach(k => { v[k] = !!(a[k] || b[k]); }); t = at; }
    track[d] = v; trackTs[d] = t;
  });
  let qaza, qazaTs;
  if (L.qazaTs > R.qazaTs) { qaza = L.qaza; qazaTs = L.qazaTs; }
  else if (R.qazaTs > L.qazaTs) { qaza = R.qaza; qazaTs = R.qazaTs; }
  else {
    qaza = {};
    new Set([...Object.keys(L.qaza), ...Object.keys(R.qaza)]).forEach(k => { qaza[k] = Math.max(+L.qaza[k] || 0, +R.qaza[k] || 0); });
    qazaTs = L.qazaTs;
  }
  return { track, trackTs, qaza, qazaTs };
}
