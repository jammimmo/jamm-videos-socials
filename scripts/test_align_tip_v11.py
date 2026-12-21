from contextlib import redirect_stderr
import difflib
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import Mock

from align_tip_v11 import (
    DOMAIN_BOUNDARY_METHOD, PHONE_WINDOW_EVIDENCE, PhoneEvidenceError, SignatureEvidenceError, align, align_with_phone_retry, outro_boundary,
    align_with_signature_retry, recognize_initial_words, recognize_words, report_alignment_failure, tokens,
    AlignmentFailure, align_with_missing_speech_window, alignment_failure_diagnostics, audible_windows, bounded_domain_boundary, canonical_signature_brand,
)
from audit_tip_v11_speech import recognize_model_wav


SEGMENTS = [
    {'id': 'greeting', 'text': 'Salam alikoum ! Nanga def ?'},
    *[{'id': identifier, 'text': text} for identifier, text in zip(
        ('hook', 'step1', 'step2', 'step3', 'takeaway', 'services', 'tools'),
        (
            'Le choix du logement commence par des observations utiles pendant la visite.',
            'Préparez les points importants avant votre arrivée et gardez vos questions sous la main.',
            'Comparez ce que vous voyez sur place avec les informations déjà communiquées.',
            'Prenez des notes sur ce qui mérite une confirmation après votre visite.',
            'Relisez vos observations tranquillement pour choisir le logement qui vous convient.',
            'Jamm Immo accompagne votre achat, votre vente et la gestion locative.',
            'Les simulations de rentabilité et de frais acquisition sont disponibles en ligne.',
        ))],
    {'id': 'domain', 'text': 'Retrouvez notre site jamm immo point com.', 'caption': 'jammimmo.com'},
    {'id': 'contact', 'text': 'Vous pouvez nous appeler ou écrire sur WhatsApp pour poser vos questions.'},
    {'id': 'phone', 'text': 'Plus deux cent vingt et un, soixante-seize, neuf cent quarante-quatre, quarante-huit, quarante-neuf.',
     'caption': '+221 76 944 48 49'},
    {'id': 'socials', 'text': 'Retrouvez Jamm Immo sur nos réseaux sociaux pour découvrir les prochains conseils.'},
    {'id': 'signature', 'text': 'À bientôt Jamm Immo Kër gu baax xel mu dal !'},
]


def speech(segments):
    words = [token for segment in segments for token in tokens(segment['text'])]
    step = 69 / len(words)
    return [{'word': token, 'start': .2 + index * step, 'end': .2 + (index + .8) * step}
            for index, token in enumerate(words)]


def phone_gap():
    words = speech(SEGMENTS)
    index = next(i for i, word in enumerate(words) if word['word'] == 'plus')
    phone_count = len(tokens(next(segment['text'] for segment in SEGMENTS if segment['id'] == 'phone')))
    return (words[:index] + words[index + phone_count:], words[index:index + phone_count], index,
            [(word['start'], word['end']) for word in words])


class V11AlignmentTest(unittest.TestCase):
    def test_compact_boundary_is_independent_of_phone_or_signature_recognition(self):
        words = speech(SEGMENTS[:8])
        i = next(n for n,w in enumerate(words) if w['word']=='jamm')
        words[i]['word'] = 'Jam'
        start = outro_boundary(SEGMENTS, words, 70)
        self.assertGreaterEqual(start, words[i-1]['end'])
        self.assertLessEqual(start, words[i]['start'])
        self.assertIsNone(outro_boundary(SEGMENTS, words[:i], 70))
        self.assertIsNone(outro_boundary(SEGMENTS, words+words, 70))


    def test_only_remeasures_one_bounded_audible_gap_after_a_coverage_failure(self):
        failure = AlignmentFailure('missing', 'script_coverage_low', observed_words_count=3, expected_words=8)
        rows = [{'word': 'mot', 'start': start, 'end': start + 1, 'probability': .9} for start in [0, 7, 14]]
        for duration, sound in [(15, []), (15, [(0, 15)]), (48, [(15, 48)])]:
            with self.subTest(duration=duration, sound=sound):
                retry = Mock()
                with self.assertRaises(AlignmentFailure):
                    align_with_missing_speech_window(Mock(side_effect=failure), rows, duration, sound, retry)
                retry.assert_not_called()
        retry = Mock()
        self.assertEqual(align_with_missing_speech_window(lambda current: 'matched', rows, 15, [(0, 15)], retry), ('matched', rows))
        retry.assert_not_called()
        for recovered in [
            [{'word': 'interdit', 'start': 0, 'end': 3, 'probability': .9}],
            [{'word': 'incertain', 'start': 3, 'end': 4, 'probability': .5}],
            [{'word': 'hors', 'start': 6, 'end': 8, 'probability': .9}],
        ]:
            with self.subTest(recovered=recovered):
                retry = Mock(return_value=recovered)
                check = Mock(side_effect=failure)
                with self.assertRaises(AlignmentFailure):
                    align_with_missing_speech_window(check, rows, 15, [(1, 7)], retry)
                retry.assert_called_once_with(1, 7)
                check.assert_called_once_with(rows)
    def test_point_contributes_no_word_anchor_or_caption_timing(self):
        words = speech(SEGMENTS)
        index = next(i for i, w in enumerate(words) if w['word'] == 'logement')
        point = {**words[index], 'end': words[index]['start']}
        sound = [(0, 70)]
        omitted = align(SEGMENTS, words[:index] + words[index + 1:], 70, sound)
        self.assertEqual(align(SEGMENTS, words[:index] + [point] + words[index + 1:], 70, sound), omitted)
        count = len(tokens(SEGMENTS[0]['text']))
        greeting_points = [{**w, 'end': w['start']} for w in words[:count]]
        with self.assertRaises(ValueError):
            align(SEGMENTS, greeting_points + words[count:], 70, sound)

    def test_pre_alignment_codes_for_invalid_plan_audio_and_coverage(self):
        words = speech(SEGMENTS)
        sound = [(0, 70)]
        cases = [
            (SEGMENTS, words, 4, sound, 'duration_invalid', {'duration_ms': 4000}),
            (SEGMENTS, words, 70, [], 'no_audible_windows', {'row_count': len(words)}),
            ([{'id': 'SECRET', 'text': '?!'}], words, 70, sound, 'empty_segment', {'segment_index': 0}),
            (SEGMENTS, [{**w, 'word': 'SECRET'} for w in words], 70, sound,
             'script_coverage_low', {'ratio_permille': 0}),
            (SEGMENTS, [{**w, 'start': 0, 'end': .1} for w in words], 70, sound,
             'scene_too_short', {'segment_index': 0, 'span_ms': 0}),
        ]
        for segments, rows, duration, windows, code, metrics in cases:
            with self.subTest(code=code), self.assertRaises(ValueError) as rejected:
                align(segments, rows, duration, windows)
            diagnostic = alignment_failure_diagnostics(rejected.exception)
            self.assertEqual(diagnostic['alignment_code'], code)
            self.assertEqual({key: diagnostic[key] for key in metrics}, metrics)
            self.assertNotIn('SECRET', str(diagnostic))
        self.assertEqual(alignment_failure_diagnostics(ValueError('SECRET')), {
            'reason': 'alignment_evidence_invalid', 'alignment_code': 'unclassified_value_error',
        })

    def deferred_domain_fixture(self):
        segments = [row if row['id'] != 'domain' else {
            **row, 'text': 'Retrouvez-nous sur notre site, jamm immo point com.',
        } for row in SEGMENTS]
        words = speech(segments)
        first = sum(len(tokens(row['text'])) for row in segments[:8]) + 5
        heard = [*words[:first], {**words[first], 'word': 'diamimo', 'end': words[first + 2]['end']},
                 *words[first + 3:]]
        return segments, heard, first

    def test_domain_timing_defers_only_with_explicit_option_without_rewriting_speech(self):
        segments, heard, _ = self.deferred_domain_fixture()
        original = [row.copy() for row in heard]
        with self.assertRaisesRegex(ValueError, 'pronunciation.*domain'):
            align(segments, heard, 70)
        actual = align(segments, heard, 70, defer_domain=True)
        self.assertEqual(actual['domainEvidenceMethod'], DOMAIN_BOUNDARY_METHOD)
        self.assertEqual(actual['deferredChecks'], ['domain_audio', 'visible_domain_cta'])
        self.assertTrue(actual['reviewRequired'])
        self.assertEqual(heard, original)
        self.assertEqual(actual['segments'][8]['text'], segments[8]['text'])
        self.assertEqual(actual['segments'][8]['end'], actual['segments'][9]['start'])
        self.assertEqual(len(actual['phoneGroups']), 5)

    def test_recorded_diamimo_window_locates_timing_without_certifying_domain_audio(self):
        # Exact ASR timings from the 16 November normalized local take.
        # This is a boundary regression, not a fresh decode or voice approval.
        segments = [
            {'id': 'tools', 'text': 'Les simulations restent indicatives.'},
            {'id': 'domain', 'text': 'Retrouvez-nous sur notre site, jamm immo point com.'},
            {'id': 'contact', 'text': 'Vous pouvez nous appeler ou nous écrire sur WhatsApp au même numéro.'},
        ]
        rows = [
            ('indicatives.', 44.32, 44.96), ('Retrouvez', 45.48, 46), ('-nous', 46, 46.1),
            ('sur', 46.1, 46.32), ('notre', 46.32, 46.48), ('site,', 46.48, 46.74),
            ('diamimo', 46.94, 47.68), ('.com.', 47.68, 48.18), ('Vous', 48.36, 48.7),
            ('pouvez', 48.7, 48.92), ('nous', 48.92, 49.1), ('appeler', 49.1, 49.5),
            ('ou', 49.5, 49.76), ('nous', 49.76, 50),
        ]
        groups = [tokens(segment['text']) for segment in segments]
        expected = [word for group in groups for word in group]
        actual, stamps = [], []
        for word, start, end in rows:
            for token in tokens(word):
                actual.append(token)
                stamps.append((start, end))
        matcher = difflib.SequenceMatcher(None, expected, actual, autojunk=False)
        mapping = {block.a + i: block.b + i for block in matcher.get_matching_blocks() for i in range(block.size)}
        self.assertTrue(bounded_domain_boundary(segments, 1, groups, len(groups[0]), mapping, actual, stamps))
        self.assertNotIn('jamm', actual)
        self.assertNotIn('point', actual)

    def test_domain_timing_rejects_missing_competing_or_unbounded_anchors(self):
        segments, heard, first = self.deferred_domain_fixture()
        before, domain, com, contact, following = heard[:first], heard[first], heard[first + 1], heard[first + 2], heard[first + 3:]
        invalid = (
            [*before, domain, {**com, 'word': 'fr'}, contact, *following],
            [*before, domain, {**com, 'word': 'com com'}, contact, *following],
            [*before, {**domain, 'word': 'un deux trois quatre cinq'}, com, contact, *following],
            [*before, domain, com, {**contact, 'word': 'indécis'}, *following],
            [*before[:-1], {**before[-1], 'word': 'indécis'}, domain, com, contact, *following],
        )
        for words in invalid:
            with self.subTest(words=words[first - 1:first + 3]), self.assertRaisesRegex(ValueError, 'pronunciation.*domain'):
                align(segments, words, 70, defer_domain=True)
        for update in ({'text': 'Retrouvez-nous sur notre site, autre point com.'}, {'id': 'other'}):
            changed = [row if i != 8 else {**row, **update} for i, row in enumerate(segments)]
            if update.get('id'):
                # The explicit defer mechanism is bound to the domain scene.
                with self.assertRaisesRegex(ValueError, 'Insufficient speech evidence: other'):
                    align(changed, heard, 70, defer_domain=True)
            else:
                with self.assertRaisesRegex(ValueError, 'pronunciation.*domain'):
                    align(changed, heard, 70, defer_domain=True)

    def test_domain_deferral_preserves_phone_and_signature_validation(self):
        segments, heard, _ = self.deferred_domain_fixture()
        index = next(i for i, word in enumerate(heard) if word['word'] == 'seize')
        changed = [*heard[:index], {**heard[index], 'word': 'quinze'}, *heard[index + 1:]]
        with self.assertRaises(PhoneEvidenceError):
            align(segments, changed, 70, defer_domain=True)
        ending = len(tokens(segments[-1]['text']))
        changed = heard[:-ending] + [{**row, 'word': 'murmure'} for row in heard[-ending:]]
        with self.assertRaises(SignatureEvidenceError):
            align(segments, changed, 70, defer_domain=True)

    def test_keeps_authored_steps_and_formats_the_full_number_in_digits(self):
        alignment = align(SEGMENTS, speech(SEGMENTS), 70)
        self.assertEqual([s['id'] for s in alignment['segments']], [s['id'] for s in SEGMENTS])
        self.assertGreater(alignment['durationInFrames'], 1800)
        self.assertEqual([c['text'] for c in alignment['captions'] if c['text'].startswith('+')], ['+221 76 944 48 49'])
        self.assertTrue(all(len(c['text']) <= 55 for c in alignment['captions']))
        self.assertEqual(len(alignment['phoneGroups']), 5)
        self.assertTrue(all(a['end'] < b['start'] for a, b in zip(
            alignment['phoneGroups'], alignment['phoneGroups'][1:])))
        self.assertTrue(alignment['reviewRequired'])

    def test_preroll_stays_after_the_last_word_when_both_scene_anchors_agree(self):
        words = speech(SEGMENTS)
        index = sum(len(tokens(row['text'])) for row in SEGMENTS[:6])
        previous, leading = words[index - 1], words[index]
        previous['end'] = leading['start'] - .02
        alignment = align(SEGMENTS, words, 70)
        cut = alignment['segments'][6]['start']
        self.assertEqual(cut, previous['end'])
        self.assertEqual(alignment['segments'][5]['end'], cut)
        self.assertEqual([caption['end'] for caption in alignment['captions']
                          if caption['start'] < cut][-1], cut)

        previous['word'] = 'incertain'
        unconfirmed = align(SEGMENTS, words, 70)
        self.assertAlmostEqual(unconfirmed['segments'][6]['start'], leading['start'] - .08)

    def test_unconfirmed_next_word_uses_a_measured_pause_after_an_exact_line_end(self):
        words = speech(SEGMENTS)
        boundary = sum(len(tokens(row['text'])) for row in SEGMENTS[:7])
        for word in words[boundary:]:
            word['start'] += .42
            word['end'] += .42
        words[boundary]['word'] = 'Jam'
        words[boundary + 1]['word'] = 'Imo'
        sound = [(word['start'], word['end']) for word in words]
        with_pause = align(SEGMENTS, words, 70, sound)
        self.assertAlmostEqual(with_pause['segments'][7]['start'], words[boundary]['start'] - .18)
        self.assertTrue(with_pause['reviewRequired'])

        # Continuous speech, or an uncertain prior line end, cannot establish
        # a replacement timing simply because the next start is uncertain.
        continuous = sound[:boundary - 1] + [(sound[boundary - 1][0], sound[boundary][1])] + sound[boundary + 1:]
        for evidence, last_word in [(continuous, words[boundary - 1]['word']), (sound, 'indécis')]:
            with self.subTest(last_word=last_word):
                changed = [*words[:boundary - 1], {**words[boundary - 1], 'word': last_word}, *words[boundary:]]
                result = align(SEGMENTS, changed, 70, evidence)
                self.assertAlmostEqual(result['segments'][7]['start'], words[boundary + 2]['start'] - .08)

    def test_wrong_phone_and_trailing_dead_air_fail(self):
        words = speech(SEGMENTS)
        index = next(i for i, word in enumerate(words) if word['word'] == 'neuf')
        words[index]['word'] = 'sept'
        with self.assertRaisesRegex(ValueError, 'pronunciation.*phone'):
            align(SEGMENTS, words, 70)
        with self.assertRaisesRegex(ValueError, 'excessive silence'):
            align(SEGMENTS, speech(SEGMENTS), 75)

    def test_padded_minimum_counts_all_final_silence_and_still_requires_the_signature(self):
        duration = 58.5
        rate = 24_000
        rows = [{**word, 'start': word['start'] * .8, 'end': word['end'] * .8}
                for word in speech(SEGMENTS)]
        # 56.5 s of input with 0.5 or 0.6 s of native silence, then 2 s of zeros.
        def windows(audible_samples):
            pcm = b'\x00\x10' * audible_samples + bytes(2 * (int(duration * rate) - audible_samples))
            return list(audible_windows(pcm, rate))

        sound = windows(56 * rate)
        self.assertEqual(align(SEGMENTS, rows, duration, sound)['segments'][-1]['id'], 'signature')
        with self.assertRaisesRegex(ValueError, 'excessive silence') as rejected:
            align(SEGMENTS, rows, duration, windows(int(55.9 * rate)))
        self.assertEqual(alignment_failure_diagnostics(rejected.exception)['alignment_code'], 'trailing_silence')
        with self.assertRaisesRegex(ValueError, 'signature'):
            align(SEGMENTS, rows[:-len(tokens(SEGMENTS[-1]['text']))], duration, sound)

    def test_phone_window_recovers_only_absent_number_with_small_timestamp_overlap(self):
        full, phone, index, sound = phone_gap()
        phone[0] = {**phone[0], 'start': full[index - 1]['end'] - .06}
        focused = Mock(return_value=[full[index - 1], *phone])
        recognize_tail = Mock()
        with self.assertRaises(PhoneEvidenceError):
            align(SEGMENTS, full, 70, sound)

        actual = align_with_phone_retry(SEGMENTS, full, 70, sound, recognize_tail, focused)
        focused.assert_called_once_with(full[index - 1]['end'] - .44, full[index]['start'])
        recognize_tail.assert_not_called()
        expected = align(SEGMENTS, [*full[:index], *phone, *full[index:]], 70, sound)
        self.assertEqual(actual, {**expected, 'phoneEvidenceMethod': PHONE_WINDOW_EVIDENCE})

    def test_phone_window_is_skipped_for_an_already_recognized_number(self):
        words = speech(SEGMENTS)
        focused = Mock()
        sound = [(word['start'], word['end']) for word in words]
        self.assertEqual(align_with_phone_retry(SEGMENTS, words, 70, sound, Mock(), focused),
                         align(SEGMENTS, words, 70, sound))
        focused.assert_not_called()

    def test_phone_window_does_not_replace_a_competing_word_or_guess_an_anchor(self):
        full, phone, index, sound = phone_gap()
        competing = {**phone[2], 'word': 'sept'}
        unconfirmed = [*full[:index - 1], {**full[index - 1], 'word': 'murmure'}, *full[index:]]
        for words in ([*full[:index], competing, *full[index:]], unconfirmed):
            with self.subTest(words=words[index - 1:index + 1]):
                focused = Mock(return_value=phone)
                with self.assertRaises(PhoneEvidenceError):
                    align_with_phone_retry(SEGMENTS, words, 70, sound, Mock(), focused)
                focused.assert_not_called()

    def test_phone_window_requires_exact_complete_words_and_bounded_valid_timings(self):
        full, phone, index, sound = phone_gap()
        for result in (phone[:-1], [*phone[:3], {**phone[3], 'word': 'sept'}, *phone[4:]],
                       [{**phone[0], 'start': float('nan')}, *phone[1:]],
                       [{**phone[0], 'start': full[index - 1]['end'] - .11}, *phone[1:]],
                       [{**phone[0], 'word': 'murmure'}, *phone],
                       [{**phone[0], 'word': 'au plus'}, *phone[1:]]):
            with self.subTest(first_word=result[0]):
                focused = Mock(return_value=result)
                with self.assertRaises(PhoneEvidenceError):
                    align_with_phone_retry(SEGMENTS, full, 70, sound, Mock(), focused)
                focused.assert_called_once()

    def test_phone_window_refuses_multiple_exact_reads_or_changed_script(self):
        full, phone, index, sound = phone_gap()
        start, end = full[index - 1]['end'], full[index]['start']
        step = (end - start) / (len(phone) * 2 + 1)
        twice = [{**word, 'start': start + i * step, 'end': start + (i + .5) * step}
                 for i, word in enumerate(phone + phone)]
        focused = Mock(return_value=twice)
        with self.assertRaises(PhoneEvidenceError):
            align_with_phone_retry(SEGMENTS, full, 70, sound, Mock(), focused)
        focused.assert_called_once()

        changed = [{**segment, 'text': segment['text'].replace('quarante-neuf', 'quarante-sept')}
                   if segment['id'] == 'phone' else segment for segment in SEGMENTS]
        focused.reset_mock()
        with self.assertRaises(PhoneEvidenceError):
            align_with_phone_retry(changed, full, 70, sound, Mock(), focused)
        focused.assert_not_called()

    def test_phone_window_rejects_a_quiet_gap_before_decoding(self):
        full, phone, index, sound = phone_gap()
        start, end = full[index - 1]['end'], full[index]['start']
        quiet = [(a, b) for a, b in sound if b <= start or a >= end]
        quiet.extend((position, position + .05) for position in
                     [start + (end - start) * fraction for fraction in (.25, .50, .75)])
        focused = Mock(return_value=phone)
        with self.assertRaises(PhoneEvidenceError):
            align_with_phone_retry(SEGMENTS, full, 70, sorted(quiet), Mock(), focused)
        focused.assert_not_called()

    def test_phone_window_rejects_a_recognized_word_with_no_voiced_span(self):
        full, phone, _, sound = phone_gap()
        silent_word = phone[5]
        sound.remove((silent_word['start'], silent_word['end']))
        focused = Mock(return_value=phone)
        with self.assertRaises(PhoneEvidenceError):
            align_with_phone_retry(SEGMENTS, full, 70, sound, Mock(), focused)
        focused.assert_called_once()

    def test_decoder_scalar_offsets_become_plain_floats_before_validation(self):
        class DecoderScalar(float):
            def __add__(self, offset):
                return DecoderScalar(super().__add__(offset))

        words = [SimpleNamespace(word='plus', start=DecoderScalar(.25), end=DecoderScalar(.5), probability=DecoderScalar(.79))]
        model = Mock()
        model.transcribe.return_value = ([SimpleNamespace(words=words)], None)
        observed = recognize_words(model, 'local.wav', beam_size=5, time_offset=54)
        self.assertEqual(observed, [{'word': 'plus', 'start': 54.25, 'end': 54.5, 'probability': .79}])
        self.assertIs(type(observed[0]['probability']), float)
        self.assertIs(type(observed[0]['start']), float)
        self.assertIs(type(observed[0]['end']), float)
        model.transcribe.assert_called_once_with('local.wav', language='fr', beam_size=5,
                                                word_timestamps=True, condition_on_previous_text=False,
                                                initial_prompt=None, hotwords=None, vad_filter=False)

    def test_reviewed_source_uses_qualifier_beam_without_changing_legacy_decode(self):
        words = [SimpleNamespace(word='plus', start=.25, end=.5, probability=.79)]
        model = Mock()
        model.transcribe.return_value = ([SimpleNamespace(words=words)], None)

        list(recognize_model_wav(model, 'reviewed.wav'))
        qualifier_call = model.transcribe.call_args
        model.reset_mock()
        model.transcribe.return_value = ([SimpleNamespace(words=words)], None)
        recognize_initial_words(model, 'reviewed.wav', reviewed_source=True)
        self.assertEqual(model.transcribe.call_args, qualifier_call)

        model.reset_mock()
        model.transcribe.return_value = ([SimpleNamespace(words=words)], None)
        recognize_initial_words(model, 'legacy.wav', reviewed_source=False)
        self.assertEqual(model.transcribe.call_args.kwargs['beam_size'], 1)

    def test_phone_recovery_does_not_exempt_the_signature_gate(self):
        full, phone, _, sound = phone_gap()
        ending_count = len(tokens(SEGMENTS[-1]['text']))
        missing_signature = full[:-ending_count]
        focused = Mock(return_value=phone)
        with self.assertRaises(SignatureEvidenceError):
            align_with_phone_retry(SEGMENTS, missing_signature, 70, sound, lambda _: [], focused)
        focused.assert_called_once()

    def test_retries_only_the_signature_and_rechecks_the_full_contract(self):
        words = speech(SEGMENTS)
        tail_length = len(tokens(SEGMENTS[-1]['text']))
        body, ending = words[:-tail_length], words[-tail_length:]
        unclear = [{**word, 'word': 'inaudible'} for word in ending]
        sound = [(word['start'], word['end']) for word in words]
        recognize_tail = Mock(return_value=ending)

        with self.assertRaisesRegex(ValueError, 'Insufficient speech evidence: signature'):
            align(SEGMENTS, body + unclear, 70, sound)
        alignment = align_with_signature_retry(SEGMENTS, body + unclear, 70, sound, recognize_tail)
        recognize_tail.assert_called_once_with(body[-1]['end'])
        self.assertEqual(alignment['method'], 'french-v11-word-anchors-signature-retry')
        self.assertTrue(alignment['reviewRequired'])
        self.assertEqual(alignment['phoneGroups'], align(SEGMENTS, words, 70, sound)['phoneGroups'])
        self.assertEqual(alignment['segments'][-1]['text'], SEGMENTS[-1]['text'])

    def test_signature_retry_rejects_audible_but_unrelated_words(self):
        words = speech(SEGMENTS)
        tail_length = len(tokens(SEGMENTS[-1]['text']))
        body, ending = words[:-tail_length], words[-tail_length:]
        unclear = [{**word, 'word': 'murmure'} for word in ending]
        recognize_tail = Mock(return_value=unclear)
        sound = [(word['start'], word['end']) for word in words]

        with self.assertRaisesRegex(SignatureEvidenceError, 'Insufficient speech evidence: signature') as rejected:
            align_with_signature_retry(SEGMENTS, body + unclear, 70, sound, recognize_tail)
        self.assertEqual(rejected.exception.reason, 'signature_closing_unrecognized')
        recognize_tail.assert_called_once()

    def test_complete_full_signature_preserves_rows_before_trying_an_incomplete_focused_decode(self):
        body = speech(SEGMENTS)[:-len(tokens(SEGMENTS[-1]['text']))]
        scale = 60.38 / body[-1]['end']
        body = [{**row, 'start': row['start'] * scale, 'end': row['end'] * scale} for row in body]
        specs = [('À', 60.78, 61.30), ('bientôt', 61.30, 61.64), ('!', 61.64, 62.10),
                 ('Jam', 62.10, 62.68), ('Imo,', 62.68, 63.18),
                 ('suite', 63.68, 63.90), ('du', 63.90, 64.26), ('son', 64.26, 64.50),
                 ('final', 64.94, 65.72)]
        tail = [{'word': word, 'start': start, 'end': end} for word, start, end in specs]
        duration = 66.16
        sound = [(0, 60.4), (61.2, 61.7), (62.1, 63.2), (63.7, 64.6), (64.8, 65.8)]
        focused = Mock(return_value=tail[:2])
        canonical = [*tail[:3], {**tail[3], 'word': 'jamm'}, {**tail[4], 'word': 'immo'}, *tail[5:]]
        result = align_with_signature_retry(SEGMENTS, body + tail, duration, sound, focused)
        self.assertEqual(result, align(SEGMENTS, body + canonical, duration, sound))
        self.assertEqual([r['word'] for r in tail], [word for word, _, _ in specs])
        focused.assert_not_called()

        for label, observed in {
            'missing brand word': [*tail[:4], *tail[5:]],
            'reversed brand': [*tail[:3], {**tail[3], 'word': 'Imo'}, {**tail[4], 'word': 'Jam'}, *tail[5:]],
            'wide gap': [*tail[:3], {**tail[3], 'end': 62.45}, *tail[4:]],
            'truncated continuation': tail[:6],
            'crosses the preceding word': [{**tail[0], 'start': 60.35}, *tail[1:]],
        }.items():
            with self.subTest(label=label), self.assertRaises(SignatureEvidenceError) as rejected:
                align_with_signature_retry(SEGMENTS, body + observed, duration, sound, focused)
            self.assertEqual(rejected.exception.reason, 'signature_retry_insufficient')
            focused.assert_called_once_with(body[-1]['end'])
            focused.reset_mock()

    def test_split_signature_brand_uses_one_focused_decode_and_preserves_each_timestamp(self):
        # Observed closing timestamps; neutral words stand in for unconfirmed
        # ASR output beyond the brand. No private transcription is necessary.
        specs = [(' À', 57.02, 57.70), (' bientôt !', 57.70, 58.08),
                 (' Jam', 58.50, 58.86), (' Imo,', 58.86, 59.16),
                 (' suite', 59.64, 60.18), (' du', 60.44, 60.60), (' son', 60.60, 60.98)]
        tail = [{'word': word, 'start': start, 'end': end} for word, start, end in specs]
        body = speech(SEGMENTS)[:-len(tokens(SEGMENTS[-1]['text']))]
        scale = 57.12 / body[-1]['end']
        body = [{**w, 'start': w['start'] * scale, 'end': w['end'] * scale} for w in body]
        full = [*body, {**tail[0], 'start': 57.12}, tail[1]]
        duration = 61.337
        sound = [(0, 59.20), (59.60, 60.20), (60.40, 61.00)]
        with self.assertRaises(SignatureEvidenceError):
            align(SEGMENTS, body + tail, duration, sound)
        fixed = canonical_signature_brand(tail, sound, duration)
        self.assertEqual([w['word'] for w in fixed[2:4]], ['jamm', 'immo'])
        self.assertEqual([(w['start'], w['end']) for w in fixed], [(w['start'], w['end']) for w in tail])
        focused = Mock(return_value=tail)
        result = align_with_signature_retry(SEGMENTS, full, duration, sound, focused)
        self.assertEqual(result['method'], 'french-v11-word-anchors-signature-retry')
        def signature_start(alignment):
            return alignment['segments'][-1]['start']
        self.assertAlmostEqual(signature_start(result), 57.12)
        self.assertAlmostEqual(result['segments'][-2]['end'], 57.12)
        social_caption = next(c for c in result['captions'] if c['text'].endswith('prochains conseils.'))
        self.assertAlmostEqual(social_caption['end'], 57.12)
        self.assertAlmostEqual(signature_start(align(SEGMENTS, body + fixed, duration, sound)), 56.94)
        # A raw retry can pass on À, bientôt and dal alone. The same measured
        # prior-word endpoint still owns the cut when no brand repair ran.
        raw_tail = [*tail[:-1], {**tail[-1], 'word': 'dal'}]
        raw_retry = align_with_signature_retry(SEGMENTS, full, duration, sound, Mock(return_value=raw_tail))
        self.assertAlmostEqual(signature_start(raw_retry), 57.12)
        self.assertAlmostEqual(raw_retry['segments'][-2]['end'], 57.12)
        # A wrong/missing terminal anchor, an intervening token, a different scene, a fully consumed
        # opening, or overlap beyond the measured crop cannot extend the preceding scene.
        wrong_scene = [*SEGMENTS[:-2], {**SEGMENTS[-2], 'id': 'other'}, SEGMENTS[-1]]
        ambiguous_body = [{**body[0], 'word': 'prochains'}, {**body[1], 'word': 'conseils'}, *body[2:]]
        for label, segments, prior, focused_rows in [
            ('unanchored', SEGMENTS, [*body[:-2], {**body[-2], 'word': 'ailleurs'}, body[-1]], fixed),
            ('intervening', SEGMENTS, [*body, {**body[-1], 'word': 'autre', 'start': 57.01}], fixed),
            ('wrong scene', wrong_scene, body, fixed),
            ('opening too early', SEGMENTS, body, [{**fixed[0], 'start': 57.00}, *fixed[1:]]),
            ('opening swallowed', SEGMENTS, body, [{**fixed[0], 'end': 57.12}, *fixed[1:]]),
            ('duplicate prior anchor', SEGMENTS, ambiguous_body, fixed),
        ]:
            with self.subTest(clamp=label):
                ordinary = align(segments, prior + focused_rows, duration, sound)
                guarded = align(segments, prior + focused_rows, duration, sound, signature_boundary=57.12)
                self.assertAlmostEqual(signature_start(guarded), signature_start(ordinary))
                self.assertLess(signature_start(guarded), 57.12)
        focused.assert_called_once()
        self.assertEqual([w['word'] for w in tail[2:4]], [' Jam', ' Imo,'])

        def change(index, **fields):
            return [*tail[:index], {**tail[index], **fields}, *tail[index + 1:]]
        negatives = {
            'amputated': (tail[:4], sound),
            'one continuation row': (tail[:5], sound),
            'isolated brand': (tail[2:], sound),
            'brand before farewell': ([*tail[2:4], *tail[:2], *tail[4:]], sound),
            'reversed brand': (change(2, word=' Imo')[:3] + change(3, word=' Jam')[3:], sound),
            'large gap': (change(2, end=58.65), sound),
            'closed sentence': (change(2, word=' Jam!'), sound),
            'repeated pair': ([*tail, *tail[2:4]], sound),
            'overlap': (change(3, start=58.84), sound),
            'reused time': (change(3, start=58.50, end=58.86), sound),
            'silent after brand': (tail, [(0, 59.16)]),
            'silent under continuation': (tail, [(0, 59.20), (59.21, 59.63), (59.64, 60.23), (60.61, 61.15)]),
        }
        for name, (observed, audible) in negatives.items():
            with self.subTest(name=name):
                self.assertIsNone(canonical_signature_brand(observed, audible, duration))
                with self.assertRaises(ValueError):
                    align_with_signature_retry(SEGMENTS, full, duration, audible, lambda _: observed)

    def test_partial_retry_is_reported_without_changing_the_failed_result(self):
        words = speech(SEGMENTS)
        tail_length = len(tokens(SEGMENTS[-1]['text']))
        body, ending = words[:-tail_length], words[-tail_length:]
        sound = [(word['start'], word['end']) for word in words]
        with self.assertRaises(SignatureEvidenceError) as rejected:
            align_with_signature_retry(SEGMENTS, body + ending[:2], 70, sound, lambda _: ending[2:4])
        self.assertEqual(rejected.exception.diagnostics(), {
            'reason': 'signature_retry_insufficient', 'alignment_code': 'signature_retry_insufficient',
            'matched_words': 2, 'expected_words': 10,
        })

    def test_failure_marker_contains_only_a_predefined_code(self):
        with TemporaryDirectory() as directory, redirect_stderr(StringIO()) as stderr:
            marker = Path(directory) / 'failure'
            report_alignment_failure(ValueError('Unexpected private transcript'), marker)
            self.assertEqual(marker.read_text(), 'alignment_evidence_invalid\n')
            self.assertNotIn('private transcript', stderr.getvalue())
            report_alignment_failure(ValueError('Exact contact pronunciation not recognized: phone'), marker)
            self.assertEqual(marker.read_text(), 'phone_evidence_unconfirmed\n')

    def test_no_retry_after_a_short_but_silent_ending(self):
        words = speech(SEGMENTS)
        body = words[:-len(tokens(SEGMENTS[-1]['text']))]
        sound = [(word['start'], word['end']) for word in body]
        recognize_tail = Mock()

        with self.assertRaisesRegex(SignatureEvidenceError, 'Insufficient speech evidence: signature') as rejected:
            align_with_signature_retry(SEGMENTS, body, body[-1]['end'] + 2.2, sound, recognize_tail)
        self.assertEqual(rejected.exception.reason, 'signature_tail_too_quiet')
        recognize_tail.assert_not_called()

    def test_does_not_redecode_when_contact_or_the_preceding_boundary_is_unproven(self):
        words = speech(SEGMENTS)
        sound = [(word['start'], word['end']) for word in words]
        recognize_tail = Mock()
        phone_word = next(i for i, word in enumerate(words) if word['word'] == 'neuf')
        wrong_phone = [*words[:phone_word], {**words[phone_word], 'word': 'sept'}, *words[phone_word + 1:]]
        with self.assertRaisesRegex(ValueError, 'pronunciation.*phone'):
            align_with_signature_retry(SEGMENTS, wrong_phone, 70, sound, recognize_tail)

        ending_boundary = next(i for i, word in enumerate(words) if word['word'] == 'conseils')
        unanchored = words[:ending_boundary] + [{**word, 'word': 'murmure'} for word in words[ending_boundary:]]
        with self.assertRaisesRegex(SignatureEvidenceError, 'Insufficient speech evidence: signature') as rejected:
            align_with_signature_retry(SEGMENTS, unanchored, 70, sound, recognize_tail)
        self.assertEqual(rejected.exception.reason, 'signature_boundary_unconfirmed')
        recognize_tail.assert_not_called()


class GreetingWindowTests(unittest.TestCase):
    def setUp(self):
        # Preserve the original four lexical measurements, including the unaliased
        # Alekoum, on a synthetic suffix whose first hook token starts at 2.36 s.
        self.focus = [
            {'word': word, 'start': start, 'end': end, 'probability': p}
            for word, start, end, p in [('Salam', 0., .74, .827), ('Alekoum', .74, 1.56, .777),
                                        ('Nanga', 1.84, 2.1, .704), ('Def', 2.1, 2.28, .941)]
        ]
        suffix = speech(SEGMENTS)[4:]
        shift = 2.36 - suffix[0]['start']
        self.suffix = [{**w, 'start': w['start'] + shift, 'end': w['end'] + shift,
                        'probability': .99} for w in suffix]
        self.sound = [(w['start'], w['end']) for w in self.focus + self.suffix]
        self.full = [dict(w) for w in self.suffix]
        self.full[0]['probability'] = .113

    def run_alignment(self, callback, words=None, sound=None):
        return align_with_phone_retry(SEGMENTS, self.full if words is None else words, 70,
                                      self.sound if sound is None else sound, Mock(), Mock(),
                                      recognize_greeting=callback)

    def test_exact_three_focused_anchors_use_one_bounded_crop(self):
        callback = Mock(return_value=self.focus)
        result = self.run_alignment(callback)
        callback.assert_called_once_with(2.36)
        self.assertEqual(result['greetingEvidenceMethod'], 'french-v11-pinned-greeting-window')
        self.assertEqual(self.focus[1]['word'], 'Alekoum')

    def test_unproven_position_leaves_the_original_lexical_route_available(self):
        from unittest.mock import patch

        with patch('align_tip_v11.greeting_speech_samples', return_value=0):
            args = (SEGMENTS, self.full, 70, self.sound, Mock(), Mock())
            raw = bytes(70 * 24000 * 2)
            result = align_with_phone_retry(*args, opening_pcm=raw, recognize_greeting=lambda _: self.focus)
            self.assertEqual(result, self.run_alignment(lambda _: self.focus))
            with self.assertRaises(ValueError):
                align_with_phone_retry(*args, opening_pcm=raw, recognize_greeting=lambda _: [])

    def test_focused_invalid_anchors_and_measurements_do_not_recover(self):
        for index, replacement in [(2, {'word': 'autre'}), (0, {'probability': .10}),
                                   (3, {'probability': float('nan')}), (3, {'end': 2.37}),
                                   (2, {'start': 1.2}), (3, {'start': 2.28})]:
            with self.subTest(index=index, replacement=replacement):
                rows = [dict(row) for row in self.focus]
                rows[index].update(replacement)
                with self.assertRaises(ValueError):
                    self.run_alignment(Mock(return_value=rows))
        rows = [dict(row) for row in self.focus]
        rows[0].pop('probability')
        with self.assertRaises(ValueError):
            self.run_alignment(Mock(return_value=rows))

    def test_unvoiced_opening_and_ambiguous_hook_do_not_trigger_recovery(self):
        quiet = [(w['start'], w['end']) for w in self.suffix]
        for words, sound in [(self.full, quiet),
                             ([*self.full[:3], *[{**w, 'word': self.full[i]['word']} for i, w in enumerate(self.full[3:6])],
                               *self.full[6:]], self.sound)]:
            callback = Mock(return_value=self.focus)
            with self.assertRaises(ValueError):
                self.run_alignment(callback, words, sound)
            callback.assert_not_called()

    def test_unbounded_or_low_confidence_hook_and_lost_greeting_slots(self):
        for update in [{'start': -.2}, {'probability': float('inf')}, {'probability': .59}]:
            words = [dict(w) for w in self.full]
            words[1].update(update)
            callback = Mock(return_value=self.focus)
            with self.subTest(update=update), self.assertRaises(ValueError):
                self.run_alignment(callback, words)
            callback.assert_not_called()
        for rows in [self.focus[:-1], [*self.focus, self.focus[-1]], self.focus[::-1]]:
            with self.subTest(rows=len(rows)), self.assertRaises(ValueError):
                self.run_alignment(Mock(return_value=rows))

    def test_already_aligned_greeting_does_not_decode_another_prefix(self):
        words = speech(SEGMENTS)
        sound = [(w['start'], w['end']) for w in words]
        callback = Mock()
        self.assertEqual(self.run_alignment(callback, words, sound), align(SEGMENTS, words, 70, sound))
        callback.assert_not_called()


class CorroboratedSignatureTests(unittest.TestCase):
    def setUp(self):
        # Two observations of a synthetic closing use 9c1's measured times
        # and confidences. Neither continuation token is a credited script word.
        body = speech(SEGMENTS)[:-len(tokens(SEGMENTS[-1]['text']))]
        scale = 56.72 / body[-1]['end']
        self.body = [{**w, 'start': w['start'] * scale, 'end': w['end'] * scale,
                      'probability': .999} for w in body]
        self.segments = [*SEGMENTS[:-1], {**SEGMENTS[-1], 'text': 'À bientôt ! Jamm Immo ! Kër gu baax, xel mu dal !'}]
        self.duration = 62.409
        self.sound = [(0, 62.02)]
        self.full, self.focus = [
            [{'word': word, 'start': start / 24000, 'end': end / 24000, 'probability': p}
             for word, start, end, p in zip(words, starts, ends, confidence)]
            for words, starts, ends, confidence in [
                ([' A', ' bientôt', ' Djam', ' Imo', ' suite', ' finale'],
                 [1361280,1380480,1391520,1419360,1428960,1457280],
                 [1380480,1391520,1419360,1428960,1457280,1488480],
                 [.074,.999,.917,.998,.541,.7]),
                ([' A', ' bientôt.', ' Djam', ' Imo,', ' suite', ' finale.'],
                 [1358880,1381440,1404480,1419840,1440480,1465920],
                 [1381440,1391040,1419840,1427520,1456800,1488480],
                 [.534,.998,.699,.685,.720,.754]),
            ]
        ]

    def compare(self, full, focus, sound=None, segments=None):
        callback = Mock(return_value=focus)
        result = align_with_signature_retry(self.segments if segments is None else segments, self.body + full, self.duration,
                                            self.sound if sound is None else sound, callback)
        callback.assert_called_once_with(self.body[-1]['end'])
        return result

    def test_corroborated_canonical_djam_imo_closing_preserves_source_rows_and_script(self):
        originals = [[dict(row) for row in rows] for rows in (self.full, self.focus)]
        result = self.compare(self.full, self.focus)
        self.assertEqual(result['segments'][-1]['text'], self.segments[-1]['text'])
        self.assertEqual(result['segments'][-1]['id'], 'signature')
        self.assertEqual([self.full, self.focus], originals)

    def test_french_crop_stopping_at_the_farewell_retains_full_recording_evidence(self):
        # Two decodes of the November 29 recording. Continuation words are
        # placeholders: only timing and the French farewell/brand receive credit.
        scale = 59.78 / self.body[-1]['end']
        self.body = [{**row, 'start': row['start'] * scale, 'end': row['end'] * scale} for row in self.body]
        self.duration = 64.708
        self.sound = [(0, self.duration)]
        def rows(values):
            return [dict(zip(('word', 'start', 'end', 'probability'), value)) for value in values]
        full = rows([(' A',59.78,60.42,.109), (' bientôt',60.42,60.76,1.), (' Djam',60.76,61.76,.848),
                     (' Imo',61.76,62.24,.999), (' autre',62.24,63.32,.586), (' suite',63.32,63.88,.589),
                     (' finale',63.88,64.26,.833)])
        focused = rows([(' À',59.68,60.46,.25), (' bientôt.',60.46,60.76,.998)])
        result = self.compare(full, focused)
        self.assertEqual(result['segments'][-1]['text'], self.segments[-1]['text'])
        for bad_full, bad_crop, sound in [
            ([*full[:2], {**full[2], 'word': 'Jean'}, *full[3:]], focused, self.sound),
            ([*full[:2], {**full[2], 'probability': .5}, *full[3:]], focused, self.sound),
            (full[:4], focused, self.sound), (full, focused, [(0, 62.30)]),
            (full, focused + [{**full[2], 'word': 'ailleurs'}], self.sound),
            (full, [focused[0], {**focused[1], 'probability': .5}], self.sound),
            (full, [focused[0], {**focused[1], 'end': 61.5}], self.sound),
            (full, [{**focused[0], 'end': 59.96}, {**focused[1], 'start': 59.96, 'end': 60.1}], self.sound),
        ]:
            with self.subTest(full=bad_full, crop=bad_crop, sound=sound), self.assertRaises(ValueError):
                self.compare(bad_full, bad_crop, sound=sound)

    def test_corroboration_cannot_be_borrowed_from_another_decode_or_a_wrong_brand(self):
        for which in range(2):
            for index, change in [(2, {'word': 'Djan'}), (3, {'word': 'Imu'}),
                                  (2, {'probability': .599}), (3, {'probability': float('nan')}),
                                  (3, {'probability': None}), (1, {'word': 'après'}),
                                  (3, {'start': 58.8}), (2, {'end': 58.89})]:
                with self.subTest(which=which, index=index, change=change):
                    captures = [[dict(row) for row in rows] for rows in (self.full, self.focus)]
                    captures[which][index].update(change)
                    with self.assertRaises(ValueError):
                        self.compare(*captures)

    def test_not_a_general_brand_alias_and_never_evidence_over_silence(self):
        changed = [*SEGMENTS[:-1], {**SEGMENTS[-1], 'text': 'À bientôt Jamm Immo salut les amis du jour !'}]
        with self.assertRaises(ValueError):
            self.compare(self.full, self.focus, segments=changed)
        for sound in [[(0,58.), (59.6,62.02)], [(0,59.54)]]:
            with self.assertRaises(ValueError):
                self.compare(self.full, self.focus, sound=sound)

    def test_two_farewells_allow_one_bounded_read_with_the_prior_phrase(self):
        full, first = self.full[:2], self.focus[:2]
        strong = [*self.body[-2:], *[{**row, 'probability': .97} for row in self.full]]
        strong[4]['word'], strong[5]['word'] = 'Jamm', 'Immo'
        untouched = [dict(row) for row in self.body + full]
        reader = Mock(side_effect=[first, strong])
        result = align_with_signature_retry(self.segments, self.body + full, self.duration, self.sound, reader)
        self.assertEqual(result['method'], 'french-v11-word-anchors-signature-retry')
        self.assertEqual([call.args[0] for call in reader.call_args_list],
                         [self.body[-1]['end'], self.body[-2]['start']])
        self.assertEqual(self.body + full, untouched)
        self.assertEqual(result['segments'][-1]['text'], self.segments[-1]['text'])
        for index, changes in ((4, {'word': 'Jean'}), (5, {'probability': .599}), (0, {'word': 'autres'}),
                               (6, {'word': 'non'}), (2, {'start': self.body[-1]['end'] - .01}),
                               (7, {'end': self.duration + .1}), (4, {'probability': float('nan')})):
            bad = [dict(row) for row in strong]
            bad[index].update(changes)
            with self.subTest(index=index, mutation=changes), self.assertRaises(SignatureEvidenceError):
                align_with_signature_retry(self.segments, self.body + full, self.duration, self.sound,
                                           Mock(side_effect=[first, bad]))
        for bad in ([], strong[:6], strong[:-1], strong[:4] + strong[5:]):
            with self.assertRaises(SignatureEvidenceError):
                align_with_signature_retry(self.segments, self.body + full, self.duration, self.sound,
                                           Mock(side_effect=[first, bad]))
        for prior, crop, sound in ((full, first, [(0, 58.25), (61.1, 61.3)]),
                                   (full + [{**self.full[2], 'word': 'ailleurs'}], first, self.sound),
                                   (full, [*first, {**self.focus[2], 'word': 'autre'}], self.sound)):
            reader = Mock(side_effect=[crop, strong])
            with self.assertRaises(SignatureEvidenceError):
                align_with_signature_retry(self.segments, self.body + prior, self.duration, sound, reader)
            reader.assert_called_once()

    def test_disjoint_brand_windows_or_duplicate_socials_boundary_do_not_corroborate(self):
        shifted = [dict(r) for r in self.focus]
        shifted[2].update(start=59.6, end=59.8)
        shifted[3].update(start=59.8, end=60.)
        shifted[4].update(start=60.05, end=60.75)
        with self.assertRaises(ValueError):
            self.compare(self.full, shifted)
        self.body[0]['word'], self.body[1]['word'] = 'prochains', 'conseils'
        with self.assertRaises(ValueError):
            self.compare(self.full, self.focus)


class GreetingPositionTests(unittest.TestCase):
    def setUp(self):
        from unittest.mock import patch

        suffix = speech(SEGMENTS)[4:]
        shift = 2.36 - suffix[0]['start']
        self.hook = [{**w, 'start': w['start'] + shift, 'end': w['end'] + shift,
                      'probability': .99} for w in suffix]
        self.prefix = {'word': 'bonjour', 'start': .24, 'end': .64, 'probability': .52}
        self.words = [self.prefix, *self.hook]
        self.sound = [(.16, 1.44), (1.65, 2.17), *((w['start'], w['end']) for w in self.hook)]
        self.pcm = (1200).to_bytes(2, 'little', signed=True) * (70 * 24000)
        self.recrop = Mock(return_value=[])
        self.vad = self.enterContext(patch('align_tip_v11.greeting_speech_samples', return_value=16384))

    def run_position(self, words, segments=SEGMENTS):
        return align_with_phone_retry(segments, words, 70, self.sound, Mock(return_value=[]),
                                      Mock(return_value=[]), recognize_greeting=self.recrop,
                                      opening_pcm=self.pcm)

    def test_opaque_prefix_ends_at_unique_french_hook_without_changing_later_scenes(self):
        reference_opening = [{**w, 'probability': .99} for w in speech(SEGMENTS)[:4]]
        control = align(SEGMENTS, [*reference_opening, *self.hook], 70, self.sound)
        original = [dict(w) for w in self.words]
        result = self.run_position(self.words)
        self.assertEqual(result['greetingEvidenceMethod'], 'french-v11-pcm-vad-before-hook-v1')
        evidence = result['greetingPositionEvidence']
        self.assertEqual((evidence['end_sample'], evidence['speech_samples_16k']), (round(2.36 * 24000), 16384))
        self.assertEqual(result['phoneGroups'], control['phoneGroups'])
        self.assertEqual(result['segments'][2:], control['segments'][2:])
        self.assertEqual(result['captions'][0]['text'], SEGMENTS[0]['text'])
        self.assertEqual(sum(c['text'] == SEGMENTS[0]['text'] for c in result['captions']), 1)
        self.assertEqual(self.words, original)
        self.recrop.assert_not_called()

    def test_ambiguous_hook_and_protected_or_crossing_prefix_fail(self):
        def alter(i, **changes):
            return [*self.words[:i], {**self.words[i], **changes}, *self.words[i + 1:]]
        duplicate = [*self.words[:4], *[{**w, 'word': self.hook[i]['word']}
                     for i, w in enumerate(self.words[4:7])], *self.words[7:]]
        cases = [(alter(1, word='autre'), SEGMENTS), (alter(2, probability=.59), SEGMENTS),
                 (alter(0, end=2.5), SEGMENTS), (alter(0, word='221'), SEGMENTS),
                 (alter(0, word='sans'), SEGMENTS), (duplicate, SEGMENTS),
                 (self.words, [{**SEGMENTS[0], 'text': 'Bonne journée !'}, *SEGMENTS[1:]])]
        for words, segments in cases:
            with self.subTest(prefix=words[0], hook=words[1:4], literal=segments[0]), self.assertRaises(ValueError):
                self.run_position(words, segments)

    def test_clean_greeting_uses_existing_measurement_without_vad(self):
        words = speech(SEGMENTS)
        sound = [(w['start'], w['end']) for w in words]
        actual = align_with_phone_retry(SEGMENTS, words, 70, sound, Mock(), Mock(),
                                       recognize_greeting=self.recrop, opening_pcm=self.pcm)
        self.assertEqual(actual, align(SEGMENTS, words, 70, sound))
        self.vad.assert_not_called()
        self.recrop.assert_not_called()


class ReviewedClosingBrandTests(unittest.TestCase):
    def setUp(self):
        self.scenes = [*SEGMENTS[:-2],
            {'id': 'socials', 'text': 'Suivez aussi Jamm Immo sur nos réseaux sociaux pour retrouver nos prochains conseils.'},
            {'id': 'signature', 'text': 'À bientôt ! Jamm Immo ! Kër gu baax, xel mu dal !'}]
        self.duration = 62.28754166666667

        def rows(words, starts, ends, confidence):
            return [dict(word=w, start=s, end=e, probability=p)
                    for w, s, e, p in zip(words.split(), starts, ends, confidence)]
        # Timing-only fixture. The two final placeholders never receive lexical credit.
        context = rows('pour retrouver nos prochains conseils',
                       [56.86,57.16,57.50,57.66,58.0], [57.16,57.50,57.66,58.0,58.30],
                       [.9994,.9953,.9995,.9999,.9995])
        earlier = speech(self.scenes)[:-15]
        factor = 56.80 / earlier[-1]['end']
        self.body = [{**r, 'probability':.99,'start':r['start']*factor, 'end':r['end']*factor}
                     for r in earlier] + context
        self.full = rows('À bientôt Jame Imo suite finale',
                         [58.3,58.92,59.56,60.02,60.7,61.4], [58.92,59.2,60.02,60.28,61.12,62.02],
                         [.5142,.9995,.357,.8072,.5838,.7886])
        self.crop = rows('À bientôt Jamme Imo suite finale',
                         [58.2,58.92,59.62,60.1,60.7,61.54], [58.92,59.2,60.1,60.28,61.12,62],
                         [.5514,.9957,.4485,.8372,.6297,.756])
        self.wider = rows('pour retrouver nos prochains conseils À bientôt Jam Imo suite finale',
                          [57.06,57.22,57.48,57.66,58.,58.58,58.92,59.64,59.98,60.68,61.32],
                          [57.22,57.48,57.66,58.,58.32,58.92,59.2,59.98,60.28,61.14,62.],
                          [.8813,.9838,.9905,.9952,.9843,.6623,.9985,.7602,.5561,.5976,.7122])
        self.sound = [(0,58.30),(58.80,59.2),(59.56,60.28),(60.7,61.12),(61.4,62)]

    def close(self, *, reviewed=True, greeting=False):
        from unittest.mock import patch
        self.decoder = Mock(side_effect=[self.crop, self.wider])
        body = self.body if not greeting else [
            {'word':'bonjour', 'start':.3, 'end':.78, 'probability':.5}, *self.body[4:]]
        with patch('align_tip_v11.greeting_speech_samples', return_value=16384):
            return align_with_phone_retry(self.scenes, body + self.full, self.duration, self.sound,
                self.decoder, Mock(side_effect=AssertionError), reviewed_signature=reviewed,
                opening_pcm=(1200).to_bytes(2,'little',signed=True)*1494901 if greeting else None)

    def test_reproduces_two_matches_without_new_authority(self):
        with self.assertRaises(SignatureEvidenceError) as failed:
            self.close(reviewed=False)
        self.assertEqual(failed.exception.reason, 'signature_retry_insufficient')
        self.assertEqual(failed.exception.metrics, {'matched_words':2, 'expected_words':10})
        self.decoder.assert_called_once_with(58.3)

    def test_reread_uses_one_native_canonical_brand_without_splicing(self):
        untouched = [dict(r) for r in self.body + self.full + self.crop + self.wider]
        result = self.close()
        clean = canonical_signature_brand(self.wider[5:], self.sound, self.duration)
        expected = align(self.scenes, self.body + clean, self.duration, self.sound, signature_boundary=58.30)
        self.assertEqual(result, {**expected, 'method':'french-v11-word-anchors-signature-retry'})
        self.assertTrue(result['reviewRequired'])
        self.assertEqual([c.args[0] for c in self.decoder.call_args_list], [58.3,57.16])
        self.assertEqual(untouched, self.body + self.full + self.crop + self.wider)
        self.assertEqual(result['segments'][-1]['text'], self.scenes[-1]['text'])

    def test_greeting_vad_path_rechecks_both_closings(self):
        result = self.close(greeting=True)
        self.assertEqual(result['greetingEvidenceMethod'], 'french-v11-pcm-vad-before-hook-v1')
        self.assertEqual(result['method'], 'french-v11-word-anchors-signature-retry')
        self.assertTrue(result['reviewRequired'])
        self.assertEqual(self.decoder.call_count, 2)

    def test_another_script_conflict_amount_or_weak_existing_imo_never_triggers(self):
        for source, index, change in [
            (self.full, 2, {'word':'autre'}), (self.crop, 2, {'probability':.85}),
            (self.full, 3, {'probability':.599}), (self.crop, 3, {'probability':float('nan')}),
            (self.crop, 4, {'word':'non'}), (self.full, 5, {'word':'50'}),
            (self.body, -4, {'word':'ailleurs'}), (self.body, -2, {'probability':.59}),
            (self.scenes, -1, {'text':SEGMENTS[-1]['text']}),
        ]:
            saved = source[index]
            source[index] = {**saved, **change}
            with self.subTest(index=index, change=change), self.assertRaises(SignatureEvidenceError):
                self.close()
            self.decoder.assert_called_once()
            source[index] = saved

    def test_no_partial_or_invented_correction_no_stitching_no_loop(self):
        for index, change in [(0, {'word':'autre'}), (1, {'word':'autre'}), (5, {'word':'et'}),
                              (7, {'word':'Jamme'}), (7, {'probability':.599}), (8, {'word':'mot'}),
                              (8, {'start':60.20}), (8, {'end':60.03}), (9, {'word':'jamais'}),
                              (10, {'word':'50'}), (10, {'end':65})]:
            saved = self.wider[index]
            self.wider[index] = {**saved, **change}
            with self.subTest(index=index, change=change), self.assertRaises(SignatureEvidenceError):
                self.close()
            self.assertEqual(self.decoder.call_count,2)
            self.wider[index] = saved
        self.wider = self.wider[:-1]
        with self.assertRaises(SignatureEvidenceError):
            self.close()

    def test_silent_or_short_continuation_never_extends_a_brand(self):
        self.sound[-1] = (61.40,61.60)
        with self.assertRaises(SignatureEvidenceError):
            self.close()
        self.decoder.assert_called_once()

    def test_reviewed_mixed_language_suffix_can_have_different_word_breaks(self):
        # Same audio intervals, but the mixed-language suffix is segmented
        # into 2, 3 and 4 rows. Keep the credit limited to the French words.
        for source in (self.crop, self.wider):
            row = source.pop()
            source.extend([{**row, 'word':'syl', 'end':61.76}, {**row, 'word':'labe', 'start':61.76}])
        row = self.wider.pop(-3)
        self.wider[-2:-2] = [{**row, 'word':'te', 'end':60.90}, {**row, 'word':'st', 'start':60.90}]
        result = self.close()
        self.assertTrue(result['reviewRequired'])
        self.assertEqual(result['method'], 'french-v11-word-anchors-signature-retry')
        self.assertEqual(self.decoder.call_count, 2)
        self.assertEqual(result['segments'][-1]['text'], self.scenes[-1]['text'])
        self.assertEqual(result['segments'][-1]['end'], result['durationInFrames'] / 30)
        with self.assertRaises(SignatureEvidenceError):
            self.close(reviewed=False)

    def test_segmented_slogan_still_requires_speech_matching_the_other_passes(self):
        for source in (self.full, self.crop, self.wider):
            saved = list(source)
            row = source.pop()
            source.extend([{**row, 'word':'syl', 'end':61.76}, {**row, 'word':'labe', 'start':61.76}])
            for change in [{'word':'jamais'}, {'word':'15'}, {'word':'Jamm'}, {'word':'Immo'},
                           {'word':'!'}, {'start':61.55}, {'end':float('nan')}, {'end':64},
                           {'start':61.76, 'end':61.76}]:
                original = source[-1]
                source[-1] = {**original, **change}
                # Test the new evidence path directly. The ordinary aligner
                # may independently count a literal brand token as a third word.
                from align_tip_v11 import measured_closing_brand
                with self.subTest(change=change):
                    self.assertIsNone(measured_closing_brand(
                        self.scenes, self.body + self.full, len(self.body), self.crop,
                        58.3, self.sound, self.duration, lambda _: self.wider))
                    if change.get('word') not in ('Jamm', 'Immo'):
                        with self.assertRaises(AlignmentFailure):
                            self.close()
                source[-1] = original
            source[:] = saved
        # A newly asserted extra row is voiced but has no counterpart.
        self.sound.insert(-1, (61.16,61.30))
        self.wider.insert(-1, {**self.wider[-1], 'word':'extra', 'start':61.16, 'end':61.30})
        with self.assertRaises(SignatureEvidenceError):
            self.close()
