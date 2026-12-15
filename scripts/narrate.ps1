$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Speech

$narration = @'
Welcome to Q Boundary two point zero, a free quantum machine learning workbench. This recording drives the real website. Every boundary, state, measurement, and benchmark is computed live in the browser.

The guided path turns the project into a short course. Four lessons connect linear limits, quantum feature maps, state inspection, and trainability. Learners can complete tasks in any order, and progress stays only in their browser.

The workbench now compares three models on the same data. Logistic regression draws a straight line. An R B F kernel ridge model provides a serious nonlinear classical control. The two-qubit variational circuit uses re-uploaded rotations, an x-one x-two interaction, trainable angles, and entangling C-NOT gates.

Start training and watch the actual optimization. Each epoch updates every variational angle using exact parameter-shift gradients. The classical linear model trains beside it. Filled points are training data; hollow points remain held out.

The held-out results are computed now, not inserted into the page. Notice the R B F result. A strong classical kernel can outperform this small quantum model. That honesty is essential: a nonlinear quantum boundary is not evidence of quantum advantage.

The state inspector goes beneath accuracy. At this probe coordinate, the four joint amplitudes produce basis probabilities and phases. Reduced Bloch vectors show each qubit separately, while purity reveals mixed reduced states. Entanglement can shorten both vectors even when the joint state remains pure.

For reproducible work, export the experiment as J SON or download a Qiskit notebook. The notebook contains the current data, circuit, parameters, and exact training loop. It is a real notebook, verified with Qiskit, not an image of one.

You can also import a small two-feature C S V. Validation, normalization, and the train-test split run locally. Nothing is uploaded. Custom data is deliberately excluded from configuration links, while J S O N export preserves it for intentional sharing.

One initialization is not a reliable result. The benchmark trains ten independent V Q C initializations with an unchanged protocol. The chart shows the spread, mean, linear baseline, and R B F control. Export the individual runs to analyze them elsewhere.

The loss landscape is a two-parameter slice through the current model. Every pixel is a complete training-set evaluation. It shows local optimization geometry, not the full high-dimensional surface.

The trainability study is separate. It samples random global circuits at two, four, six, and eight qubits. Change depth, sample count, or random seed. Error bars show standard error, but finite samples still cannot prove that every circuit has a barren plateau.

Q Boundary works online or offline, supports dark and light themes, and keeps computation private. Its purpose is learning and reproducible experimentation. Continue with the educator guide, contribute on Git Hub, or export your next experiment to Qiskit.
'@

$wordCount = ($narration | Measure-Object -Word).Words
if ($wordCount -lt 440 -or $wordCount -gt 530) { throw "Narration must contain 440-530 words; found $wordCount." }
$projectRoot = Split-Path -Parent $PSScriptRoot
$mediaDirectory = Join-Path $projectRoot 'media'
[void][System.IO.Directory]::CreateDirectory($mediaDirectory)
$outputPath = Join-Path $mediaDirectory 'narration.wav'
$synthesizer = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $synthesizer.Rate = 0
    $synthesizer.Volume = 100
    $synthesizer.SetOutputToWaveFile($outputPath)
    $synthesizer.Speak($narration)
}
finally { $synthesizer.Dispose() }
Write-Host "Created $outputPath ($wordCount words, speech rate 0)."
