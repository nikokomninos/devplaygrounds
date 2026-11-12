"""Checks the argument-array contract shared with browser validation."""

import json
from pathlib import Path

from django.test import SimpleTestCase

from api.arguments import parse_arguments


class ArgumentContractTests(SimpleTestCase):
    def test_shared_examples_produce_exact_argument_arrays(self):
        examples = json.loads(
            (Path(__file__).resolve().parents[3] / "tests/fixtures/arguments.json").read_text()
        )

        for example in examples["valid"]:
            with self.subTest(text=example["text"]):
                self.assertEqual(parse_arguments(example["text"]), example["argv"])

        for example in examples["invalid"]:
            with self.subTest(text=example["text"]):
                with self.assertRaises(ValueError) as caught:
                    parse_arguments(example["text"])

                self.assertEqual(str(caught.exception), example["error"])

    def test_utf8_byte_limit_accepts_boundary_and_rejects_overflow(self):
        text = "😀" * 1024
        self.assertEqual(parse_arguments(text), [text])

        with self.assertRaisesMessage(ValueError, "Use at most 4,096 UTF-8 bytes."):
            parse_arguments(text + "😀")

    def test_argument_count_includes_empty_quoted_arguments(self):
        self.assertEqual(parse_arguments("'' " * 64), [""] * 64)

        with self.assertRaisesMessage(ValueError, "Use at most 64 arguments."):
            parse_arguments("'' " * 65)
