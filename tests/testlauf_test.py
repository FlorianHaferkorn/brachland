"""D880: Der Prüflauf darf schneller sein, aber keinen Fehler verschlucken und keinen Befehl auslassen."""
from __future__ import annotations

import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'tools'))
import testlauf  # noqa: E402


def starte(kette: str, tore: dict[str, str] | None = None, grenze: float = 30, zeiten: str | None = None,
           dateien: tuple[str, ...] = ()) -> tuple[int, str, list[str]]:
    tore = tore or {}
    with tempfile.TemporaryDirectory() as ordner:
        wurzel = Path(ordner)
        (wurzel / 'package.json').write_text(json.dumps({'scripts': {'test': kette, **tore}}), encoding='utf-8')
        for datei in dateien:
            (wurzel / datei).parent.mkdir(parents=True, exist_ok=True)
            (wurzel / datei).write_text('', encoding='utf-8')
        ablage = wurzel / 'cache' / 'zeiten.json'
        if zeiten is not None:
            ablage.parent.mkdir()
            ablage.write_text(zeiten, encoding='utf-8')
        aus = io.StringIO()
        with mock.patch.multiple(testlauf, WURZEL=wurzel, ZEITEN=ablage, GRENZE_S=grenze), \
                mock.patch.object(sys, 'argv', ['testlauf.py', *tore]), contextlib.redirect_stdout(aus):
            code = testlauf.main()
        spur = wurzel / 'spur'
        return code, aus.getvalue(), sorted(spur.read_text().split()) if spur.exists() else []


class Testlauf(unittest.TestCase):
    def test_jeder_befehl_laeuft_genau_einmal(self) -> None:
        code, aus, spur = starte(' && '.join(f'echo {n} >> spur' for n in 'abcdefg'), {'tor': 'echo T >> spur'})
        self.assertEqual((code, spur), (0, ['T', *'abcdefg']))
        self.assertIn('7 von 7 Testbefehlen bestanden, 1 von 1 Toren grün', aus)

    def test_roter_test_macht_den_lauf_rot_und_haelt_die_anderen_nicht_auf(self) -> None:
        code, aus, spur = starte('echo a >> spur && sh -c "echo Grund; exit 3" && echo b >> spur')
        self.assertEqual((code, spur), (1, ['a', 'b']))
        self.assertIn('Grund', aus)
        self.assertIn('2 von 3', aus)

    def test_rotes_tor_macht_den_lauf_rot(self) -> None:
        code, aus, _ = starte('true', {'tor': 'echo Blocker; false'})
        self.assertEqual(code, 1)
        self.assertIn('Blocker', aus)
        self.assertIn('1 von 1 Testbefehlen bestanden, 0 von 1 Toren', aus)

    def test_typpruefung_laeuft_einzeln_und_meldet_fehler(self) -> None:
        with mock.patch.object(testlauf, 'fuehre_aus', wraps=testlauf.fuehre_aus) as parallel:
            code, aus, spur = starte('echo Test >> spur', {
                'typecheck': 'echo Typ >> spur; exit 3',
                'validate': 'echo Inhalt >> spur',
            })
        parallel.assert_called_once()
        self.assertCountEqual(parallel.call_args.args[0], ['echo Test >> spur', 'echo Inhalt >> spur'])
        self.assertEqual((code, spur), (1, ['Inhalt', 'Test', 'Typ']))
        self.assertIn('1 von 1 Testbefehlen bestanden, 1 von 2 Toren grün', aus)

    def test_haenger_wird_beendet_und_ist_rot(self) -> None:
        code, aus, _ = starte('sleep 20', grenze=0.3)
        self.assertEqual(code, 1)
        self.assertIn('Zeitgrenze', aus)

    def test_absturz_durch_signal_ist_rot(self) -> None:
        self.assertEqual(starte("sh -c 'kill -9 $$'")[0], 1)

    def test_mehrere_dateien_ohne_test_schalter_fallen_auf(self) -> None:
        dateien = ('tests/a.test.ts', 'tests/b.test.ts')
        code, aus, spur = starte('echo tests/a.test.ts tests/b.test.ts && echo x >> spur', dateien=dateien)
        self.assertEqual((code, spur), (1, []))
        self.assertIn('nur die erste', aus)
        self.assertEqual(starte('echo --test tests/a.test.ts tests/b.test.ts', dateien=dateien)[0], 0)

    def test_doppelter_befehl_faellt_auf(self) -> None:
        self.assertEqual(starte('true && true')[0], 1)

    def test_testdatei_ohne_platz_in_der_kette_faellt_auf(self) -> None:
        dateien = ('tests/da.test.ts', 'tests/da.test.mjs', 'tests/unter/weg.test.ts', 'tests/weg_test.py', 'tests/helfer.ts')
        code, aus, spur = starte('echo tests/da.test.ts D1 >> spur && true tests/da.test.mjs', dateien=dateien)
        self.assertEqual((code, spur), (1, []))
        self.assertEqual([z.strip() for z in aus.splitlines()[1:]], ['tests/unter/weg.test.ts', 'tests/weg_test.py'])
        self.assertEqual(starte('true tests/da.test.ts', dateien=('tests/da.test.ts',))[0], 0)

    def test_kaputte_zeitendatei_stoert_nicht(self) -> None:
        self.assertEqual(starte('true', zeiten='{kaputt')[0], 0)


if __name__ == '__main__':
    unittest.main()
