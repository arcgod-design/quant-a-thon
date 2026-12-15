# QBoundary educator guide

Use this guide to teach quantum machine learning as an inspectable computational process, not as a claim that quantum models automatically outperform classical ones.

## Audience and prerequisites

Suitable for senior school, undergraduate, workshop, and self-guided learners. Students should understand coordinates and binary classification. Linear algebra and basic probability help, but no quantum computing or JavaScript experience is required.

## Learning objectives

By the end of the core lesson, students should be able to:

1. Explain why raw-feature logistic regression cannot draw a curved boundary.
2. Describe angle encoding, data re-uploading, a variational angle, and an entangling gate.
3. Connect a two-qubit statevector with basis probabilities and `⟨Z₀⟩`.
4. Explain why a reduced Bloch vector can be shorter than a unit vector.
5. Distinguish a single training run from a distribution over initialization seeds.
6. Explain why an RBF classical baseline is necessary for a fair nonlinear comparison.
7. Describe a loss landscape and the motivation for barren-plateau research without overgeneralizing.

## Preparation

- Open https://arcgod-design.github.io/quant-a-thon/ or distribute the repository and ask students to double-click `index.html`.
- No accounts, downloads to a server, or personal data are needed.
- Test projector contrast in dark and light themes. The theme button is in the header.
- Keyboard users can Tab to the quantum field and use arrow keys; `Home` resets the probe to `(0,0)`.
- The guided tabs support Left/Right arrows, `Home`, and `End`.
- Progress stays in the current browser. Clearing site data resets lesson completion.

## Core 25-minute lesson

### 0–3 minutes: Frame the question

Ask: **“How can a classifier separate classes when no straight line works?”**

Open the workbench with Two moons. Identify filled training points and open held-out points. Do not start with quantum terminology; establish the classification problem first.

### 3–8 minutes: Lab 1 — Why lines fail

1. Open lesson 1, **Why lines fail**.
2. Select **Run the comparison**.
3. Let 60 epochs finish.
4. Compare the linear, RBF, and VQC decision fields and held-out scores.

Expected default observations:

- Logistic regression: **19/24** held-out points.
- VQC seed 7: **22/24** held-out points.
- RBF kernel ridge: **24/24** held-out points.

Ask students which model is “best.” Then challenge the premise: best on what data, which split, which initialization, and according to which objective?

### 8–14 minutes: Lab 2 — Feature maps

1. Open lesson 2 and select **Try depth + encoding**.
2. The app sets depth 3 and encoding 1.6×, then starts a fresh run.
3. Compare the field with the depth-2 result.
4. Reset and try another seed or encoding value.

Explain the sequence: `RY` uploads individual features, `RZ(x₁x₂)` introduces an interaction, trainable rotations adjust the model, and CNOTs entangle the qubits. More parameters can increase expressiveness while making optimization harder.

### 14–20 minutes: Lab 3 — Inside the state

1. Open **State lab**.
2. Probe `(0.4, 0.6)` and then a point in another decision region.
3. Inspect the four joint basis probabilities, their phases, `⟨Z₀⟩`, and both reduced Bloch vectors.
4. Compare purities after training on a different depth.

For a two-qubit pure state, both reduced purities match. A value below 1 indicates a mixed reduced state, consistent with entanglement in this pure joint system. It does not by itself measure classification quality or quantum advantage.

### 20–25 minutes: Lab 4 — Trainability and evidence

1. Open **Benchmarks** and run 10 seeds.
2. Inspect the spread rather than only the mean.
3. Open the loss landscape and identify current parameters and the grid minimum.
4. Open **Trainability**, draw a new random sample, and change depth or sample count.
5. End with the limitation statement: this is a noiseless two-qubit simulator, not hardware or evidence of speedup.

## 60-minute extension

### 10 minutes: Custom data

Provide a small two-feature CSV with `x1,x2,y` headers and binary labels. Import it and inspect the deterministic split. Use non-sensitive synthetic or public teaching data.

Ask why normalization matters and why the app refuses malformed rows rather than silently repairing them.

### 15 minutes: Controlled comparisons

Change only one variable at a time:

- VQC seed;
- depth;
- encoding scale;
- learning rate;
- RBF gamma.

Record the configuration and held-out result after each change. Discuss why changing several variables together makes attribution impossible.

### 15 minutes: Reproducibility

Run 10 or 25 seeds and export the run CSV. Calculate mean and population standard deviation in a spreadsheet or notebook. Compare these values with the single seed-7 result.

### 10 minutes: Continue in Qiskit

Download the Qiskit notebook and open it in Jupyter, Kaggle, or Colab. Identify the data, circuit, expectation calculation, parameter-shift gradient, and training loop. Change one angle or one layer and rerun it.

### 10 minutes: Written explanation

Ask each student to write a short response:

> “My experiment suggests [limited observation] for [configuration and split]. It does not show [unsupported generalization] because [missing evidence].”

## Discussion questions

- Why can a nonlinear classical kernel be a more useful comparison than logistic regression?
- Does higher held-out accuracy on 24 points prove generalization? What would strengthen the evidence?
- Why do MSE and logistic cross-entropy values not belong on the same numeric scale?
- What changes when initialization changes while the dataset stays fixed?
- Why can a reduced qubit state be mixed when the joint state is pure?
- Does entanglement guarantee a better classifier?
- What can a two-parameter loss slice never show about the full parameter space?
- Why does a finite-sample variance trend not prove a universal barren plateau?

## Common misconceptions

| Misconception | Correction |
|---|---|
| Quantum means faster | Two-qubit browser simulation cannot establish computational speedup. |
| Entanglement guarantees advantage | Entanglement changes the model family; it does not guarantee useful generalization. |
| A unit Bloch vector is always “better” | Reduced purity describes mixedness, not classification performance. |
| One high score is the model’s expected score | Initialization and data splits can change results. Report distributions. |
| Logistic regression is the only classical comparison | Nonlinear classical models such as RBF kernels solve curved problems efficiently at this scale. |
| Test loss and test accuracy are interchangeable | They measure different properties and require different objectives and thresholds. |
| More layers always help | Added expressiveness can add optimization difficulty and variance. |
| A local minimum and a barren plateau are the same thing | One is local geometry; the other concerns vanishing-gradient scaling behavior. |

## Assessment rubric

A strong student submission should:

- state the dataset, split, model configuration, and epoch budget;
- include both classical controls;
- use more than one initialization;
- distinguish training loss from held-out accuracy;
- include an observation from the state inspector;
- preserve results through JSON, benchmark CSV, or Qiskit export;
- state at least two limitations without using “quantum advantage” as a conclusion.

## Classroom privacy and offline use

QBoundary performs computation locally. CSV content is not uploaded, and custom rows are not included in configuration URLs. JSON export intentionally contains the train/test points, so students should review it before sharing. No telemetry or account system is included.
