import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
notebook = json.loads((root / 'tools' / 'qboundary-verification.ipynb').read_text(encoding='utf-8'))
namespace = {}
for cell in notebook['cells']:
    if cell['cell_type'] == 'code':
        exec(compile(''.join(cell['source']), '<qboundary-notebook>', 'exec'), namespace)
expected_loss = 0.4293285267977063
assert abs(namespace['final_train_loss'] - expected_loss) < 1e-9, namespace['final_train_loss']
assert abs(namespace['test_accuracy'] - 22 / 24) < 1e-12, namespace['test_accuracy']
print(json.dumps({'qiskit_notebook': 'PASS', 'final_train_loss': namespace['final_train_loss'], 'test_accuracy': namespace['test_accuracy']}, indent=2))
