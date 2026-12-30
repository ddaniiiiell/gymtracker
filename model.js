/* Each log has its own storage key so separate entries never overwrite each other. */
const Journal = (() => {
  const prefix = "setline.v1.";
  const routine = [
    { name: "Weighted push-up", target: "8–12", count: 3, load: 25, sides: 1 },
    { name: "Pistol squat", target: "4–6", count: 3, load: 0, sides: 2 },
    {
      name: "One-arm dumbbell row",
      target: "12–25",
      count: 3,
      load: 20,
      sides: 2,
    },
    {
      name: "Single-leg Romanian deadlift",
      target: "8–15",
      count: 2,
      load: 20,
      sides: 2,
    },
  ];
  const pad = (n) => String(n).padStart(2, "0");
  function dateKey(d = new Date()) {
    return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
  }
  function asDate(value) {
    return new Date(value + "T12:00:00");
  }
  function shift(value, days) {
    const date = asDate(value);
    date.setDate(date.getDate() + days);
    return dateKey(date);
  }
  function monday(value) {
    return shift(value, -((asDate(value).getDay() + 6) % 7));
  }
  function validDate(value) {
    return (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      value >= "1900-01-01" &&
      value <= dateKey() &&
      dateKey(asDate(value)) === value
    );
  }
  function get(key) {
    return JSON.parse(localStorage.getItem(prefix + key) || "null");
  }
  function put(key, value) {
    localStorage.setItem(prefix + key, JSON.stringify(value));
  }
  function remove(key) {
    localStorage.removeItem(prefix + key);
  }
  function list(type) {
    const records = [];
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix + type + "."))
        records.push(JSON.parse(localStorage.getItem(key)));
    }
    return records.sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.saved || "").localeCompare(a.saved || ""),
    );
  }
  function newSession() {
    return {
      id: crypto.randomUUID(),
      title: "Full body strength",
      date: dateKey(),
      moves: routine.map((m) => ({
        name: m.name,
        sides: m.sides,
        target: m.target,
        sets: Array.from({ length: m.count }, () => ({
          reps: "",
          load: String(m.load),
        })),
      })),
    };
  }
  function total(session) {
    return session.moves.reduce(
      (sum, m) =>
        sum + m.sets.reduce((s, t) => s + Number(t.reps) * m.sides, 0),
      0,
    );
  }
  function streak(workouts, now = dateKey()) {
    const weeks = new Set(workouts.map((w) => monday(w.date)));
    let week = monday(now),
      count = 0;
    if (!weeks.has(week)) week = shift(week, -7);
    while (weeks.has(week)) {
      count++;
      week = shift(week, -7);
    }
    return count;
  }
  function validWorkout(w) {
    const bounded = (n, min, max) =>
      typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
    return (
      w &&
      typeof w.id === "string" &&
      /^[\w-]{1,80}$/.test(w.id) &&
      validDate(w.date) &&
      typeof w.title === "string" &&
      w.title.trim() &&
      w.title.length <= 80 &&
      Array.isArray(w.moves) &&
      w.moves.length > 0 &&
      w.moves.every(
        (m) =>
          m &&
          typeof m.name === "string" &&
          m.name.trim() &&
          m.name.length <= 80 &&
          [1, 2].includes(m.sides) &&
          Array.isArray(m.sets) &&
          m.sets.length > 0 &&
          m.sets.every(
            (s) =>
              s &&
              Number.isInteger(s.reps) &&
              bounded(s.reps, 1, 9999) &&
              bounded(s.load, 0, 9999),
          ),
      )
    );
  }
  function validWeight(w) {
    return (
      w &&
      validDate(w.date) &&
      typeof w.lb === "number" &&
      Number.isFinite(w.lb) &&
      w.lb > 0 &&
      w.lb <= 2000
    );
  }
  return {
    prefix,
    routine,
    dateKey,
    asDate,
    shift,
    monday,
    validDate,
    get,
    put,
    remove,
    list,
    newSession,
    total,
    streak,
    validWorkout,
    validWeight,
  };
})();
