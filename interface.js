"use strict";
const $ = (id) => document.getElementById(id);
const d = window.PortfolioDemos;

function showMask() {
  const input = $("message").value.trim();
  const example = d.maskExamples[Number($("sample").value)];
  const context = $("retrieved-context").value.trim();
  if (!input) {
    $("masked").textContent = "Enter a fictional request to compare.";
    $("provider-reply").textContent = "";
    $("restored").textContent = "";
    $("mapping").replaceChildren();
    $("mask-summary").textContent = "";
    return;
  }
  const result = d.maskRequest(input,context,$("mode").value);
  const reply = d.simulateProvider(result.payload,example.language);
  $("masked").textContent = JSON.stringify(result.payload,null,2);
  $("provider-reply").textContent = reply;
  $("restored").textContent = d.restore(reply,result.tokens);
  $("mapping").replaceChildren(...[...result.tokens].map(([placeholder,value]) => {
    const row = document.createElement("tr");
    for (const text of [placeholder,value]) {
      const cell = document.createElement("td");
      cell.textContent = text;
      row.append(cell);
    }
    return row;
  }));
  const count = result.tokens.size;
  $("mask-summary").textContent = count+" unique values masked. The mapping stays in this browser for this run.";
}

function selectExample() {
  const example = d.maskExamples[Number($("sample").value)];
  $("message").value = example.input;
  $("retrieved-context").value = example.context;
  showMask();
}

function showBenchmark() {
  for (const mode of ["balanced","strict"]) {
    const {matched,missed,extra} = d.benchmark(mode);
    const row = document.createElement("tr");
    for (const value of [mode === "balanced" ? "Balanced" : "Strict",matched,missed,extra]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    $("benchmark").append(row);
  }
}

function showCost() {
  const price = $("price").value === "economy" ? [0.5,2] : [3,15];
  const cost = d.modelCost(Number($("input-tokens").value),Number($("output-tokens").value),price);
  const state = cost > Number($("budget").value) ? "Over budget" : "Within budget";
  $("cost-result").textContent = "$"+cost.toFixed(4)+" per request · $"+(cost*1000).toFixed(2)+" per month · "+state;
}

function showReplay() {
  const data = d.replay($("replay-case").value,$("friction").value);
  $("timeline").replaceChildren(...data.events.map(([kind,detail]) => {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    const description = document.createElement("span");
    title.textContent = kind;
    description.textContent = detail;
    item.append(title,description);
    return item;
  }));
  $("paper-outcome").textContent = data.eligible
    ? "Gross "+data.gross.toFixed(2)+" · friction "+data.cost.toFixed(2)+" · net "+data.net.toFixed(2)+" synthetic units"
    : data.caseId+" · No action";
}

function showAnswer() {
  const passage = d.retrieve($("question").value);
  $("answer-title").textContent = passage ? passage.title : "Insufficient evidence";
  $("answer").textContent = passage ? passage.body : "I couldn’t find a supported answer in this guide.";
  const citation = $("citation");
  citation.hidden = !passage;
  if (passage) {
    citation.href = "assets/fictional-pilot-guide.pdf#page="+passage.page;
    citation.textContent = "View PDF page "+passage.page;
  } else {
    citation.removeAttribute("href");
    citation.textContent = "";
  }
}

function showOcr() {
  const selection = $("script-filter").value;
  const displayed = d.darijaFixtures.filter(fixture => selection === "All scripts" || fixture.language === selection);
  const actual = window.OcrResults || {};
  const measured = displayed.filter(fixture => Object.hasOwn(actual,fixture.id));
  const exact = measured.filter(fixture => actual[fixture.id].normalize("NFC") === fixture.text.normalize("NFC")).length;
  const predicted = measured.filter(fixture => d.classifyDarija(actual[fixture.id]) === fixture.label).length;
  $("ocr-summary").textContent = measured.length
    ? exact+"/"+measured.length+" OCR exact matches · "+predicted+"/"+measured.length+" correct categories from measured OCR text"
    : "OCR output on this view uses labeled simulation examples.";
  $("ocr-gallery").replaceChildren(...displayed.map(fixture => {
    const isMeasured = Object.hasOwn(actual,fixture.id);
    const extracted = isMeasured ? actual[fixture.id] : fixture.simulated;
    const item = document.createElement("article");
    item.className = "ocr-item";
    const image = document.createElement("img");
    image.src = "assets/"+fixture.id+".png";
    image.alt = fixture.language+" sample, "+fixture.form;
    const list = document.createElement("dl");
    for (const [title,value] of [
      ["Reference text",fixture.text],
      [isMeasured ? "Windows OCR output" : "Simulated OCR output",extracted || "(empty)"],
      ["Classification",d.classifyDarija(extracted)+" · expected "+fixture.label]
    ]) {
      const term = document.createElement("dt");
      const description = document.createElement("dd");
      term.textContent = title;
      description.dir = "auto";
      description.textContent = value;
      list.append(term,description);
    }
    item.append(image,list);
    return item;
  }));
}

for (const [form,action] of [["mask-form",showMask],["cost-form",showCost],["replay-form",showReplay],["question-form",showAnswer]]) {
  $(form)?.addEventListener("submit", event => {
    event.preventDefault();
    action();
  });
}
if ($("mask-form")) {
  $("sample").addEventListener("change",selectExample);
  $("mode").addEventListener("change",showMask);
  selectExample();
  showBenchmark();
}
if ($("cost-form")) showCost();
if ($("replay-form")) showReplay();
if ($("question-form")) {
  for (const button of document.querySelectorAll("[data-question]")) {
    button.addEventListener("click",() => {
      $("question").value = button.dataset.question;
      showAnswer();
    });
  }
  $("question").value = "How long are pilot uploads retained?";
  showAnswer();
}
if ($("script-filter")) {
  $("script-filter").addEventListener("change",showOcr);
  showOcr();
}
