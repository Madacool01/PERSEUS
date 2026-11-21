/* Per-routine exercise plans: Settings → Exercise plans can turn the
   cross-routine sync off. Each routine then keeps its own sets/reps/weight,
   accepted coach changes and PR carry-forward stay local, and turning sync
   back on converges the copies. Previous-performance data is unaffected. */
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const store = {};
const dom = new JSDOM(html, {
  runScripts: "dangerously",
  pretendToBeVisual: true,
  url: "http://localhost/",
  beforeParse(window) {
    window.localStorage = {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; },
    };
    window.scrollTo = () => {};
  },
});
const W = dom.window;
const E = expr => W.eval(expr);
const G = name => W.eval(name);
const $ = s => W.document.querySelector(s);
const $$ = s => Array.from(W.document.querySelectorAll(s));
const click = el => el.dispatchEvent(new W.MouseEvent("click", { bubbles: true }));
let pass = 0, fail = 0;
const check = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ FAIL: " + m); } };
const section = t => console.log("\n== " + t + " ==");

(() => {
  section("Default: plans sync across routines");
  check(G("state.profile.syncExercises") === true, "syncExercises defaults to true");
  check(E("syncExercisePlansAcrossRoutines()") === true, "sync helper reads the setting");

  section("Settings → Exercise plans turns sync off");
  E("currentView='settings'; render()");
  const box = $("#set-sync-ex");
  check(Boolean(box), "settings renders the exercise-plans checkbox");
  check(box.checked === true, "checkbox reflects the default (on)");
  box.checked = false;
  click($("#set-sync-save"));
  check(E("state.profile.syncExercises") === false, "saving unchecks stores syncExercises = false");
  check(E("syncExercisePlansAcrossRoutines()") === false, "sync helper now returns false");

  section("Editing one routine no longer touches another");
  // Ring Row (ex-4) is in Workout A and Workout B.
  E("getDay('day-2').exercises.find(x=>x.exId==='ex-4').setReps = [6,6,6]");
  E("getDay('day-2').exercises.find(x=>x.exId==='ex-4').reps = 6");
  E("currentView='workouts'; planMode='edit'; planEditId='day-1'; render()");
  E("openAddEx('day-1','ex-4')");
  const inps = $$("#add-per-set .set-target-in");
  check(inps.length === 3 && inps[0].value === "8", "edit form prefills from this routine's own plan (8)");
  inps.forEach(i => { i.value = "12"; });
  click($("#add-ex-ok"));
  check(E("getDay('day-1').exercises.find(x=>x.exId==='ex-4').setReps[0]") === 12, "Workout A set 1 is 12 reps");
  check(E("getDay('day-2').exercises.find(x=>x.exId==='ex-4').setReps[0]") === 6, "Workout B keeps its own 6 reps");
  check(G("getEx('ex-4').plan") && G("getEx('ex-4').plan.setReps[0]") === 12, "last edited plan stays on the library exercise for prefills");

  section("Edit form reads the routine, not another routine's plan");
  E("openAddEx('day-1','ex-4')");
  check($$("#add-per-set .set-target-in")[0].value === "12", "Workout A shows 12");
  click($("#add-ex-cancel"));
  E("planEditId='day-2'; render(); openAddEx('day-2','ex-4')");
  check($$("#add-per-set .set-target-in")[0].value === "6", "Workout B shows 6");
  E("render()");

  section("PR carry-forward stays in the routine that was trained");
  E("carryPRsForward(getDay('day-1'), [{exId:'ex-4',setIndex:0,reps:20},{exId:'ex-4',setIndex:1,reps:20},{exId:'ex-4',setIndex:2,reps:20}], null)");
  check(E("getDay('day-1').exercises.find(x=>x.exId==='ex-4').setReps[0]") === 20, "Workout A carries the PR to 20");
  check(E("getDay('day-2').exercises.find(x=>x.exId==='ex-4').setReps[0]") === 6, "Workout B stays at 6");

  section("Previous reps/weight are still available while logging");
  E("state.sessions.push({ id:'sess-x', dayId:'day-2', dateISO:new Date().toISOString(), completedSets:[{exId:'ex-4',setIndex:0,reps:9,weight:7,rating:3}], readiness:{}, feedback:{} })");
  const last = G("lastLoggedForExerciseSet('ex-4',0)");
  check(last && last.reps === 9 && last.weight === 7, "last logged set (9 × 7kg) is found across routines");

  section("Loading/importing does not silently re-unify when sync is off");
  E("unifyExercisePlans(state)");
  check(E("getDay('day-2').exercises.find(x=>x.exId==='ex-4').setReps[0]") === 6, "unifyExercisePlans is a no-op with sync off");

  section("Turning sync back on converges the copies");
  E("currentView='settings'; render()");
  $("#set-sync-ex").checked = true;
  click($("#set-sync-save"));
  check(E("state.profile.syncExercises") === true, "syncExercises back to true");
  check(E("getDay('day-2').exercises.find(x=>x.exId==='ex-4').setReps[0]") === 20, "most recently edited plan (20) wins and reaches both routines");

  console.log("\nRESULT: " + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
