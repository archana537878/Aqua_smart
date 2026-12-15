const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const sampleRainfall = [2, 5, 15, 45, 105, 180, 190, 155, 115, 30, 6, 2];
const tankSizes = [1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000];
let lastResults = null;

const $ = id => document.getElementById(id);
function formatLitres(value) {
  return Math.round(value).toLocaleString("en-IN") + " L";
}
function createMonthInputs(values = sampleRainfall) {
  $("monthInputs").innerHTML = months.map((month, i) => `
    <div class="month-cell">
      <label for="rain-${i}">${month}</label>
      <input class="month-input" id="rain-${i}" type="number" min="0" max="2000" step="1" value="${values[i]}" aria-label="${month} rainfall in millimetres">
    </div>`).join("");
  updateAnnualRain();
}
function getRainfall() {
  return months.map((_, i) => Number($(`rain-${i}`).value));
}
function updateAnnualRain() {
  const fields = months.map((_, i) => $(`rain-${i}`)).filter(Boolean);
  const total = fields.reduce((sum, field) => sum + (Number(field.value) || 0), 0);
  $("annualRain").textContent = `${total.toLocaleString("en-IN")} mm/year`;
}
function readInputs() {
  const values = {
    roof: Number($("roofArea").value),
    runoff: Number($("runoff").value),
    people: Number($("people").value),
    perPerson: Number($("perPerson").value),
    rainfall: getRainfall()
  };
  const valid = values.roof > 0 && values.runoff > 0 && values.runoff <= 1 &&
    values.people > 0 && values.perPerson > 0 &&
    values.rainfall.every(v => Number.isFinite(v) && v >= 0 && v <= 2000);
  if (!valid) throw new Error("Please enter positive values. Runoff coefficient must be between 0 and 1, and monthly rainfall between 0 and 2,000 mm.");
  return values;
}
function simulateTank(capacity, collection, monthlyDemand) {
  let storage = 0, overflow = 0, supplied = 0, unmet = 0;
  const levels = [];
  for (let i = 0; i < 12; i++) {
    const available = storage + collection[i];
    const overflowThisMonth = Math.max(0, available - capacity);
    const waterAvailable = Math.min(capacity, available);
    const suppliedThisMonth = Math.min(waterAvailable, monthlyDemand);
    const unmetThisMonth = monthlyDemand - suppliedThisMonth;
    storage = waterAvailable - suppliedThisMonth;
    overflow += overflowThisMonth;
    supplied += suppliedThisMonth;
    unmet += unmetThisMonth;
    levels.push(storage);
  }
  return { capacity, overflow, supplied, unmet, levels };
}
function calculate() {
  try {
    const input = readInputs();
    $("validation").textContent = "";
    const collection = input.rainfall.map(mm => mm * input.roof * input.runoff);
    const monthlyDemand = input.people * input.perPerson * 30;
    const annualCollection = collection.reduce((a,b) => a+b, 0);
    const annualDemand = monthlyDemand * 12;
    const simulations = tankSizes.map(size => simulateTank(size, collection, monthlyDemand));
    // Recommend the smallest tank that meets at least 90% of demand, if one does.
    const viable = simulations.filter(s => s.supplied >= annualDemand * 0.9);
    const recommended = viable.length ? viable[0] : simulations.reduce((best, s) => s.supplied > best.supplied ? s : best, simulations[0]);
    const chosen = simulateTank(recommended.capacity, collection, monthlyDemand);
    lastResults = { input, collection, monthlyDemand, annualCollection, annualDemand, simulations, recommended: chosen };
    renderResults(lastResults);
    clearShareLink();
    return true;
  } catch (error) {
    $("validation").textContent = error.message;
    return false;
  }
}
function getSupabaseConfig() {
  const config = window.AQUASMART_SUPABASE;
  if (!config || !config.url || !config.anonKey) {
    throw new Error("Database is not configured yet. Add your Supabase project URL and anon key to supabase-config.js.");
  }
  let projectUrl;
  try {
    projectUrl = new URL(config.url);
  } catch {
    throw new Error("The Supabase project URL in supabase-config.js is not valid.");
  }
  if (projectUrl.protocol !== "https:") {
    throw new Error("The Supabase project URL must use HTTPS.");
  }
  return { url: projectUrl.origin, anonKey: config.anonKey };
}
async function callDatabase(functionName, parameters) {
  const config = getSupabaseConfig();
  const response = await fetch(`${config.url}/rest/v1/rpc/${functionName}`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(parameters)
  });
  if (!response.ok) {
    throw new Error(`Database request failed (${response.status}). Check the Supabase setup and SQL functions.`);
  }
  return response.json();
}
function clearShareLink() {
  $("shareResult").hidden = true;
  $("shareLink").removeAttribute("href");
  $("shareLink").textContent = "";
}
async function savePlan() {
  if (!calculate() || !lastResults) return;
  const title = $("planName").value.trim();
  if (!title) {
    $("saveStatus").textContent = "Enter a name for this plan.";
    $("planName").focus();
    return;
  }

  const saveButton = $("savePlanBtn");
  saveButton.disabled = true;
  $("saveStatus").textContent = "Saving your plan…";
  try {
    const saved = await callDatabase("create_saved_plan", {
      p_title: title,
      p_inputs: lastResults.input
    });
    if (!saved || !saved.id) throw new Error("The database did not return a share link. Please try again.");
    const link = new URL(window.location.href);
    link.searchParams.set("plan", saved.id);
    link.hash = "";
    $("shareLink").href = link.toString();
    $("shareLink").textContent = link.toString();
    $("shareResult").hidden = false;
    $("saveStatus").textContent = "Plan saved. Anyone with this link can view it.";
  } catch (error) {
    $("saveStatus").textContent = error.message;
  } finally {
    saveButton.disabled = false;
  }
}
async function loadSharedPlan() {
  const shareId = new URLSearchParams(window.location.search).get("plan");
  if (!shareId) return;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(shareId)) {
    $("saveStatus").textContent = "This share link is not valid.";
    return;
  }
  $("saveStatus").textContent = "Loading shared plan…";
  try {
    const saved = await callDatabase("get_saved_plan", { p_share_id: shareId });
    if (!saved || !saved.inputs) {
      $("saveStatus").textContent = "This plan could not be found.";
      return;
    }
    const input = saved.inputs;
    $("roofArea").value = input.roof;
    $("runoff").value = input.runoff;
    $("people").value = input.people;
    $("perPerson").value = input.perPerson;
    createMonthInputs(input.rainfall);
    $("planName").value = saved.title;
    calculate();
    $("saveStatus").textContent = `Loaded shared plan: ${saved.title}`;
    $("simulation").scrollIntoView({ behavior: "smooth" });
  } catch (error) {
    $("saveStatus").textContent = error.message;
  }
}
async function copyShareLink() {
  try {
    await navigator.clipboard.writeText($("shareLink").href);
    $("saveStatus").textContent = "Share link copied.";
  } catch {
    $("saveStatus").textContent = "Could not copy automatically. Select and copy the link above.";
  }
}
function renderResults(r) {
  $("statCollection").textContent = formatLitres(r.annualCollection);
  $("statDemand").textContent = formatLitres(r.monthlyDemand);
  $("statTank").textContent = r.recommended.capacity.toLocaleString("en-IN") + " L";
  $("statOverflow").textContent = formatLitres(r.recommended.overflow);
  $("tankTable").innerHTML = r.simulations.map(s => {
    const coverage = r.annualDemand ? s.supplied / r.annualDemand * 100 : 0;
    const isBest = s.capacity === r.recommended.capacity;
    return `<tr class="${isBest ? "recommended-row" : ""}">
      <td>${s.capacity.toLocaleString("en-IN")} L ${isBest ? "★" : ""}</td>
      <td>${formatLitres(s.supplied)}</td><td>${formatLitres(s.overflow)}</td>
      <td>${formatLitres(s.unmet)}</td><td><span class="performance ${isBest ? "best" : ""}">${coverage.toFixed(0)}% demand met</span></td>
    </tr>`;
  }).join("");
  const coverage = r.annualDemand ? r.recommended.supplied / r.annualDemand * 100 : 0;
  const title = r.annualCollection === 0
    ? "No rainwater collection estimated"
    : `Suggested starting option: ${r.recommended.capacity.toLocaleString("en-IN")} L tank`;
  const detail = r.annualCollection === 0
    ? "Your entered rainfall is zero for all months. Add local monthly rainfall data to get a meaningful tank comparison."
    : `In this model, this is the smallest tested tank that supplies at least 90% of annual demand, if that target is achievable. It supplies ${coverage.toFixed(1)}% of estimated annual demand, with ${formatLitres(r.recommended.overflow)} overflow and ${formatLitres(r.recommended.unmet)} unmet demand.`;
  $("recommendation").innerHTML = `<div class="recommend-icon">✦</div><div><b>${title}</b><p>${detail} Compare the table and consider seasonal dry periods, first-flush losses and space/cost constraints before selecting a real tank.</p></div>`;
  drawBarChart($("rainChart"), r.collection, "rgba(57,136,201,.78)", "rgba(57,136,201,1)");
  drawBarChart($("demandChart"), months.map(() => r.monthlyDemand), "rgba(36,154,120,.72)", "rgba(36,154,120,1)");
  drawLineChart($("storageChart"), r.recommended.levels, r.recommended.capacity);
}
function canvasSetup(canvas) {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(280, rect.width);
  const height = 250;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = width * dpr; canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  return {ctx, width, height};
}
function drawBarChart(canvas, values, fill, stroke) {
  const {ctx, width, height} = canvasSetup(canvas);
  const left = 43, right = 12, top = 16, bottom = 35;
  const chartW = width-left-right, chartH = height-top-bottom;
  const max = Math.max(1, ...values) * 1.15;
  ctx.clearRect(0,0,width,height);
  ctx.font = "10px DM Sans, sans-serif";
  for(let j=0;j<=4;j++){
    const y=top+chartH*j/4, val=max*(1-j/4);
    ctx.strokeStyle="#edf2f0";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(width-right,y);ctx.stroke();
    ctx.fillStyle="#91a09f";ctx.textAlign="right";ctx.fillText(Math.round(val/1000*10)/10+"k",left-8,y+3);
  }
  const slot=chartW/values.length, barW=Math.min(23,slot*.56);
  values.forEach((v,i)=>{
    const h=v/max*chartH, x=left+i*slot+(slot-barW)/2, y=top+chartH-h;
    ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,barW,h,4);ctx.fill();
    ctx.fillStyle="#829391";ctx.textAlign="center";ctx.fillText(months[i],x+barW/2,height-12);
  });
}
function drawLineChart(canvas, values, capacity) {
  const {ctx,width,height}=canvasSetup(canvas);
  const left=43,right=13,top=17,bottom=35,chartW=width-left-right,chartH=height-top-bottom;
  const max=Math.max(1,capacity, ...values)*1.12;
  ctx.clearRect(0,0,width,height);
  ctx.font="10px DM Sans, sans-serif";
  for(let j=0;j<=4;j++){
    const y=top+chartH*j/4,val=max*(1-j/4);
    ctx.strokeStyle="#edf2f0";ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(width-right,y);ctx.stroke();
    ctx.fillStyle="#91a09f";ctx.textAlign="right";ctx.fillText(Math.round(val/1000*10)/10+"k",left-8,y+3);
  }
  const pts=values.map((v,i)=>({x:left+i*(chartW/11),y:top+chartH-(v/max*chartH)}));
  ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.strokeStyle="#8872c8";ctx.lineWidth=3;ctx.lineJoin="round";ctx.stroke();
  pts.forEach((p,i)=>{ctx.fillStyle="#8872c8";ctx.beginPath();ctx.arc(p.x,p.y,3.5,0,Math.PI*2);ctx.fill();ctx.fillStyle="#829391";ctx.textAlign="center";ctx.fillText(months[i],p.x,height-12);});
}
function resetAll() {
  $("roofArea").value=100;$("runoff").value=.8;$("people").value=4;$("perPerson").value=100;
  createMonthInputs();calculate();
}
$("calculateBtn").addEventListener("click",calculate);
$("resetBtn").addEventListener("click",resetAll);
$("sampleBtn").addEventListener("click",()=>{createMonthInputs();calculate();});
$("savePlanBtn").addEventListener("click",savePlan);
$("copyShareLinkBtn").addEventListener("click",copyShareLink);
$("monthInputs").addEventListener("input",()=>{updateAnnualRain();});
window.addEventListener("resize",()=>{if(lastResults)renderResults(lastResults);});
createMonthInputs();
calculate();
loadSharedPlan();
