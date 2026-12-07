import importlib.util
import tempfile
import unittest
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "diagnose_frontend.py"
spec = importlib.util.spec_from_file_location("diagnose_frontend", path)
diagnose = importlib.util.module_from_spec(spec)
spec.loader.exec_module(diagnose)


class FrontendDiagnosticTests(unittest.TestCase):
    def test_isolated_entry_and_old_header_detected(self):
        entry = (path.parent / "frontend_21519/v21519/valhalla_multi_angle.js").read_text()
        self.assertEqual(diagnose.classify(entry), "CURRENT 2.15.19")
        old_script = 'const NODE="ValhallaMultiAngleCamera"; app.registerExtension({name:"Valhalla.MultiAngleCamera"});'
        self.assertIn("LEGACY", diagnose.classify(old_script))
        self.assertIn("LEGACY", diagnose.classify("Connect IMAGE, then execute node once"))
        self.assertIsNone(diagnose.classify('const unrelated = "other node";'))

    def test_local_scan_does_not_change_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            old = directory / "old.js"
            old.write_text("Connect IMAGE, then execute node once")
            self.assertEqual(list(diagnose.local_candidates(directory)),
                             [("LEGACY: exact old connect-screen wording", old)])
            self.assertEqual(old.read_text(), "Connect IMAGE, then execute node once")
