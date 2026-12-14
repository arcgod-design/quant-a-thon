$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

Add-Type -AssemblyName System.Speech

$narration = @'
Welcome to Q Boundary, where a small quantum model learns live. This is the actual website running locally, not slides. Its noiseless, two-qubit statevector V Q C evaluates gates and measurements directly in the browser.

The problem is visual: separate two curved classes. Both models receive the same deterministic split of forty-eight training points and twenty-four held-out test points. Filled dots train; hollow dots test. Logistic regression uses only raw x-one and x-two, while the circuit uses nonlinear re-uploading features.

On the left, classical logistic regression draws one linear boundary in raw space. On the right, repeated encoding, trainable rotations, an x-one x-two interaction, and entangling C-NOT gates support a nonlinear boundary. The expectation of Z-zero determines the quantum prediction.

Now I start the actual training run. Every epoch applies exact parameter-shift gradients, not finite differences, to update every trainable angle. The classical model trains beside it on identical data. Watch the epoch counter, loss, and decision fields change. These are live calculations, not canned animations.

The percentages are computed live from predictions on the twenty-four held-out points; they are not hardcoded. The comparison is about boundary shape and honest evaluation on one small problem. It is not a benchmark, and it does not claim quantum advantage.

Next, I change the experiment: concentric circles replace two moons, circuit depth increases, and the run resets before retraining. Dataset, depth, and encoding changes cannot silently reuse incompatible parameters. The new loss and scores again come from live evaluation, so the settings genuinely alter what you see.

Below, resampling builds a two-parameter slice through the current V Q C loss surface. Its twenty-three by twenty-three grid performs a real training-set evaluation for every pixel. Only the first R-Y and R-Z angles vary; the other parameters remain fixed. Markers identify the grid minimum and current parameters.

The plateau panel is separate from the two-qubit classifier. It samples sixteen depth-eight random global R-Y, R-Z circuits with an entangling ring at each qubit count. Parameter shift measures one randomly selected parameter for a local Z-zero cost. These finite samples are noisy. The trend does not prove that all circuits are barren.

The method section exposes encoding, re-uploading, entanglement, mean-squared-error optimization, and held-out measurement. This is a classical, noiseless simulator. Two qubits cannot establish speedup, and Q Boundary makes no quantum-advantage claim. Its value is transparency: the circuit, objective, split, gradients, and limitations are visible.

Run it yourself, inspect the math, and see the boundary. Source and demo repository: github.com/arcgod-design/quant-a-thon.
'@

$wordCount = ($narration | Measure-Object -Word).Words
if ($wordCount -lt 380 -or $wordCount -gt 430) {
    throw "Narration must contain 380-430 words; found $wordCount."
}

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
finally {
    $synthesizer.Dispose()
}

Write-Host "Created $outputPath ($wordCount words, speech rate 0)."
