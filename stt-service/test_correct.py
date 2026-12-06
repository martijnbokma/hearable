import unittest

from correct import pick_correction


class PickCorrectionTest(unittest.TestCase):
    def test_empty_or_echo_output_falls_back_to_raw(self):
        raw = "Hallo wereld, dit is een test."
        self.assertEqual(pick_correction(raw, ""), raw)
        self.assertEqual(pick_correction(raw, "   "), raw)

    def test_sane_correction_is_used(self):
        raw = "ik heb sanne in het cafe gezien"
        self.assertEqual(
            pick_correction(raw, "Ik heb Sanne in het café gezien."),
            "Ik heb Sanne in het café gezien.",
        )

    def test_stripped_quotes_and_prefixes(self):
        raw = "we gaan morgen naar martijn"
        self.assertEqual(
            pick_correction(raw, '"We gaan morgen naar Martijn."'),
            "We gaan morgen naar Martijn.",
        )
        self.assertEqual(
            pick_correction(raw, "Corrected: We gaan morgen naar Martijn."),
            "We gaan morgen naar Martijn.",
        )

    def test_wildly_different_length_falls_back(self):
        raw = "korte zin hier"
        self.assertEqual(pick_correction(raw, "ok"), raw)
        self.assertEqual(pick_correction(raw, "x " * 200), raw)


if __name__ == "__main__":
    unittest.main()
