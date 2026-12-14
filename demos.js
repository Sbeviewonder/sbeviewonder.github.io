(function () {
  "use strict";
  const samples = [
    {language:"English", text:"Maya Sample can be reached at maya@example.test. Please send invoice INV-2041 to Maya Sample.", expected:["Maya Sample","maya@example.test"]},
    {language:"Français", text:"Élodie Exemple attend le devis à elodie@example.test. Appeler le +33 1 00 00 00 00.", expected:["Élodie Exemple","elodie@example.test","+33 1 00 00 00 00"]},
    {language:"English", text:"Our contact is Jordan Fiction. The stockroom reference is REF-3099.", expected:["Jordan Fiction"]},
    {language:"Français", text:"Le dossier REF-3002 a été préparé pour la société Démo Atelier.", expected:[]},
    {language:"English", text:"Call (613) 555-0145 or email team@example.test. Keep tracking code REF-2026.", expected:["(613) 555-0145","team@example.test"]},
    {language:"Français", text:"Prendre rendez-vous avec Nora Imaginaire. Le devis INV-1042 est prêt.", expected:["Nora Imaginaire"]}
  ];
  const detectorRules = [
    {kind:"EMAIL", pattern:/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu},
    {kind:"PHONE", pattern:/(?<![\p{L}\d])(?:(?:\+33|0)[ .-]?[1-9](?:[ .-]?\d{2}){4}|(?:\+1[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]?\d{4})(?!\d)/gu},
    {kind:"PERSON", pattern:/(?<!\p{L})(?:Maya Sample|Élodie Exemple)(?!\p{L})/giu},
    {kind:"REFERENCE", strictOnly:true, pattern:/\b(?:INV|REF)-\d{4}\b/gu}
  ];

  const maskExamples = [
    {
      language:"en",
      input:"Draft a follow-up email to Maya Sample at maya@example.test. Confirm that quote INV-2041 will be ready Friday and include the callback number.",
      context:"Quote INV-2041 for Maya Sample will be ready Friday. Callback: (613) 555-0145."
    },
    {
      language:"fr",
      input:"Rédige un courriel de suivi à Élodie Exemple (elodie@example.test). Confirme que le devis INV-2041 sera prêt vendredi et indique le numéro de rappel.",
      context:"Le devis INV-2041 d’Élodie Exemple sera prêt vendredi. Numéro de rappel : +33 1 00 00 00 00."
    }
  ];

  function maskText(text, mode, state) {
    const found = detectorRules.flatMap(({kind, pattern, strictOnly}) =>
      strictOnly && mode !== "strict" ? [] : [...text.matchAll(pattern)].map(match => ({
        kind, value:match[0], start:match.index, end:match.index+match[0].length
      }))
    ).sort((a,b) => a.start-b.start || b.end-a.end);
    const {counts,values,source} = state;
    let offset = 0;
    let payload = "";
    for (const {kind,value,start,end} of found) {
      if (start < offset) continue;
      if (!values.has(value)) {
        const count = (counts.get(kind) || 0)+1;
        counts.set(kind,count);
        let token = "__" + kind + "_" + count + "__";
        while (source.includes(token)) token = "_" + token;
        values.set(value, token);
      }
      payload += text.slice(offset,start) + values.get(value);
      offset = end;
    }
    payload += text.slice(offset);
    return payload;
  }

  function reverseMap(values) {
    return new Map([...values].map(([value,token]) => [token,value]));
  }

  function mask(text, mode) {
    const state = {source:text,counts:new Map(),values:new Map()};
    return {payload:maskText(text,mode,state),tokens:reverseMap(state.values)};
  }

  function maskRequest(input, context, mode) {
    const state = {source:input+"\n"+context,counts:new Map(),values:new Map()};
    const payload = {
      user_request:maskText(input,mode,state),
      retrieved_context:maskText(context,mode,state)
    };
    return {payload,tokens:reverseMap(state.values)};
  }

  function simulateProvider(payload, language) {
    const person = payload.user_request.match(/_+PERSON_\d+__/)?.[0];
    const email = payload.user_request.match(/_+EMAIL_\d+__/)?.[0];
    const phone = payload.retrieved_context.match(/_+PHONE_\d+__/)?.[0];
    const reference = payload.retrieved_context.match(/_+REFERENCE_\d+__|\bINV-\d{4}\b/)?.[0];
    const usesContext = language === "fr"
      ? /devis/i.test(payload.user_request) && /prêt vendredi/i.test(payload.retrieved_context)
      : /quote/i.test(payload.user_request) && /ready Friday/i.test(payload.retrieved_context);
    if (!person || !email || !phone || !reference || !usesContext) {
      return language === "fr"
        ? "Ce scénario de démonstration a besoin d’un destinataire reconnu et du contexte du devis."
        : "This demo template needs a recognized recipient and the quote context.";
    }
    return language === "fr"
      ? "À : "+email+"\nObjet : suivi du devis "+reference+"\n\nBonjour "+person+",\n\nVotre devis sera prêt vendredi. Vous pouvez me joindre au "+phone+" pour toute question."
      : "To: "+email+"\nSubject: Quote "+reference+" follow-up\n\nHi "+person+",\n\nYour quote will be ready Friday. You can reach me at "+phone+" with any questions.";
  }

  function restore(payload, tokens) {
    const pattern = /_+[\p{Lu}]+_\d+__/gu;
    return payload.replace(pattern, match => tokens.get(match) ?? match);
  }

  function benchmark(mode) {
    const totals = {matched:0, missed:0, extra:0};
    for (const {text,expected} of samples) {
      const actual = new Set(mask(text,mode).tokens.values());
      const reference = new Set(expected);
      totals.matched += expected.filter(value => actual.has(value)).length;
      totals.missed += expected.filter(value => !actual.has(value)).length;
      totals.extra += [...actual].filter(value => !reference.has(value)).length;
    }
    return totals;
  }

  function modelCost(input, output, price) {
    return (input*price[0]+output*price[1])/1e6;
  }

  const replayCases = {
    complete:{label:"Complete evidence", source:"SYN-014", required:3, observed:3, entry:100, exit:101.2},
    missing:{label:"Missing observation", source:"SYN-015", required:3, observed:2, entry:100, exit:101.2}
  };

  function replay(caseId, frictionId) {
    const row = replayCases[caseId];
    const friction = frictionId === "higher" ? 0.008 : 0.002;
    const eligible = row.observed >= row.required;
    const gross = eligible ? row.exit-row.entry : null;
    const cost = eligible ? (row.entry+row.exit)*friction : null;
    return {
      caseId:row.source, events:[
        ["Observation",row.observed+" of "+row.required+" required records"],
        ["Decision",eligible ? "Eligible for the paper scenario" : "No action · incomplete evidence"],
        ["Outcome",eligible ? "Fixed synthetic entry and exit replayed" : "No simulated position or P&L"]
      ], eligible, gross, cost, net:eligible ? gross-cost : null
    };
  }

  const passages = [
    {page:1, title:"Pilot intake and access", body:"The fictional Cedar Bridge office accepts pilot requests through its intake form. The operations lead reviews each request before creating a workspace. Use synthetic files in the pilot.", keys:["request","requests","intake","form","apply","access","workspace","review","reviews","pilot"]},
    {page:2, title:"Retention and cleanup", body:"Synthetic pilot uploads are retained for 14 days. The workspace owner reviews the cleanup log each Friday. For early deletion, the operations lead submits a cleanup request.", keys:["retain","retained","retention","delete","deletion","cleanup","uploads","upload","files","days","long"]},
    {page:3, title:"Human review before an external send", body:"A designated human reviewer approves every outward-facing message. The reviewer verifies names and attachments, then records the approval in the pilot log.", keys:["approves","approve","approval","human","reviewer","external","send","outward","messages","message","facing"]}
  ];
  const stopwords = new Set("a an are be by can do does for how i in is it of on or the to we what when where who why with you and".split(" "));

  function retrieve(question) {
    const query = [...new Set((question.toLowerCase().match(/[a-z0-9]+/g) || []).filter(term => !stopwords.has(term)))];
    const results = passages.map(passage => ({
      passage,
      matches:query.filter(term => passage.keys.includes(term)).length
    })).sort((a,b) => b.matches-a.matches);
    const best = results[0];
    return query.length >= 2 && best.matches >= 2 && best.matches/query.length >= 0.6 && best.matches > results[1].matches
      ? best.passage : null;
  }

  const darijaFixtures = [
    {id:"ar-1", language:"Arabic script", text:"فين نلقى طوبيس؟", simulated:"فين نلقى طوبيس؟", label:"Transport", form:"clean"},
    {id:"ar-2", language:"Arabic script", text:"بغيت نقرا البرمجة", simulated:"بغيت نقرا البرمجة", label:"Study", form:"rotated"},
    {id:"ar-3", language:"Arabic script", text:"فين كاين الماكلة؟", simulated:"فين كاين الماكلة؟", label:"Food", form:"clean"},
    {id:"lat-1", language:"Latin transliteration", text:"fin nalqa tobis?", simulated:"fin nalqa tobis?", label:"Transport", form:"clean"},
    {id:"lat-2", language:"Latin transliteration", text:"bghit nqra lbarmaja", simulated:"bghit nqra lbarmaja", label:"Study", form:"rotated"},
    {id:"lat-3", language:"Latin transliteration", text:"fin kayna lmakla?", simulated:"fin kayna lmakIa?", label:"Food", form:"clean"}
  ];

  function classifyDarija(text) {
    const value = text.toLowerCase();
    if (/طوبيس|tobis/u.test(value)) return "Transport";
    if (/البرمجة|lbarmaja/u.test(value)) return "Study";
    if (/الماكلة|lmakla/u.test(value)) return "Food";
    return "Uncategorized";
  }

  const api = {samples,maskExamples,mask,maskRequest,simulateProvider,restore,benchmark,modelCost,replay,replayCases,passages,retrieve,darijaFixtures,classifyDarija};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.PortfolioDemos = api;
}());
