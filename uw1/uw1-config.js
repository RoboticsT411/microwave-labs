/* uW1 results pages: what students enter, and where each value comes from in the lab document. */
window.LAB = {
  id: "uw1",
  code: "uW1",
  title: "Microwave Transmission Measurements uW1",
  frequencies: [2.5, 2.75, 3.0, 3.25, 3.5],
  experiments: [
    {
      id: "exp1",
      title: "Experiment 1: Measurement of Power Transmission",
      ref: "Lab document: Experiment 1, Measurements steps (i) to (iv). Set-up as in Figure 1.",
      port: "2", sym: "P₂", symPlain: "P2",
      steps: { 2.5: "(i)–(ii)", other: "(iii)" },
      detHead: "Detector voltage at port 2 (mV)",
      powHead: "Transmission power P₂ (mW)", powPlain: "Transmission power P2 (mW)"
    },
    {
      id: "exp2",
      title: "Experiment 2: Measurement of Power Isolation",
      ref: "Lab document: Experiment 2, Measurements steps (i) and (ii). Set-up as in Figure 3.",
      port: "3", sym: "P₃", symPlain: "P3", ratio: true, kind: "Isolation",
      steps: { other: "(i)" },
      detHead: "Port 3 detector voltage (mV)",
      powHead: "Port 3 power P₃ (mW)", powPlain: "Port 3 power P3 (mW)"
    },
    {
      id: "exp3",
      title: "Experiment 3: Measurement of Power Reflection",
      ref: "Lab document: Experiment 3, Measurements steps (i) and (ii). Set-up as in Figure 4.",
      port: "3", sym: "P₃IR", symPlain: "P3IR", ratio: true, kind: "Reflection",
      steps: { other: "(i)" },
      detHead: "Port 3 detector voltage (mV)",
      powHead: "Reflected power P₃IR (mW)", powPlain: "Reflected power P3IR (mW)"
    },
    {
      id: "exp4",
      title: "Experiment 4: Measurement of Non-Reciprocity of Power Transmission",
      ref: "Lab document: Experiment 4, Measurements steps (i) and (ii). Set-up as in Figure 5.",
      port: "1", sym: "P₁", symPlain: "P1", ratio: true, kind: "Non-reciprocity",
      steps: { other: "(i)" },
      detHead: "Port 1 detector voltage (mV)",
      powHead: "Port 1 power P₁ (mW)", powPlain: "Port 1 power P1 (mW)"
    }
  ]
};
