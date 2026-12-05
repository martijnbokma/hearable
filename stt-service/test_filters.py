import unittest

from filters import clean_transcript


class CleanTranscriptTest(unittest.TestCase):
    def test_empty_and_whitespace(self):
        self.assertEqual(clean_transcript(""), "")
        self.assertEqual(clean_transcript("   \n\t  "), "")

    def test_bracketed_and_music_only_segments_dropped(self):
        self.assertEqual(clean_transcript("[Applause]"), "")
        self.assertEqual(clean_transcript("(geschetst gelach)"), "")
        self.assertEqual(clean_transcript("♪ ♫ …"), "")
        self.assertEqual(clean_transcript("..."), "")

    def test_known_hallucinations_dropped_case_insensitive(self):
        self.assertEqual(clean_transcript("Thank you."), "")
        self.assertEqual(clean_transcript("THANK YOU"), "")
        self.assertEqual(clean_transcript("Bedankt voor het kijken."), "")
        self.assertEqual(
            clean_transcript(
                "Ondertiteling ingediend door de Amara.org gemeenschap"
            ),
            "",
        )

    def test_real_speech_is_trimmed_and_kept(self):
        self.assertEqual(clean_transcript("  Hallo wereld.  "), "Hallo wereld.")
        self.assertEqual(
            clean_transcript("Could you repeat that?"),
            "Could you repeat that?",
        )

    def test_hallucination_inside_longer_sentence_is_kept(self):
        self.assertEqual(
            clean_transcript("She said thank you, twice."),
            "She said thank you, twice.",
        )


if __name__ == "__main__":
    unittest.main()
