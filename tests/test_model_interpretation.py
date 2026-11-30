"""Check the statistical meaning and live explanations of the position results."""
import hashlib
import json
from pathlib import Path
import re
import unittest

import numpy as np
import pandas as pd
from sklearn.model_selection import GroupShuffleSplit

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'site'
COUNTS=json.loads((SITE/'downloads/model-interpretation.json').read_text())
DISPLAY=json.loads((SITE/'downloads/explorer-data.json').read_text())


def counts(kind='logistic', evaluation='cv', metric='any_position_accuracy'):
    return COUNTS['models'][kind][evaluation][metric]


def fraction_text(kind='logistic', evaluation='cv', metric='any_position_accuracy'):
    row=counts(kind,evaluation,metric)
    return f"{row['advanced_correct']:,} / {row['records']:,}"


class InterpretationEvidenceTests(unittest.TestCase):
    def test_score_denominators_and_paired_changes_reproduce_the_saved_results(self):
        for model in DISPLAY['models']:
            for evaluation in ['cv','holdout']:
                for metric,counts in COUNTS['models'][model['id']][evaluation].items():
                    n=counts['records']
                    for arm,key in [('Baseline','baseline_correct'),('Baseline + advanced','advanced_correct')]:
                        self.assertAlmostEqual(counts[key]/n,model['result']['arms'][arm][evaluation][metric])
                    if evaluation=='cv':
                        self.assertEqual(counts['corrected']-counts['newly_mismatched'],counts['advanced_correct']-counts['baseline_correct'])
                        self.assertEqual(sum(r['records'] for r in counts['by_position']),n)
                        self.assertEqual(sum(r['correct'] for r in counts['by_position']),counts['advanced_correct'])
        for path,digest in COUNTS['source_hashes'].items():
            self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),digest)

    def test_single_position_and_multiple_label_reference_use_the_right_population(self):
        scopes=COUNTS['evaluations']
        frame=pd.read_csv(ROOT/DISPLAY['meta']['position_model_directory']/'comparison_dataset.csv')
        positions=frame.Pos.str.split(',').map(lambda labels:[p.strip() for p in labels])
        _,holdout=next(GroupShuffleSplit(n_splits=1,test_size=.2,random_state=42).split(frame,groups=frame.source_player_id))
        single=positions.map(len).eq(1).to_numpy()
        self.assertEqual(scopes['cv']['any_position_accuracy']['records'],len(frame))
        self.assertEqual(scopes['cv']['single_position_accuracy']['records'],int(single.sum()))
        self.assertEqual(scopes['holdout']['any_position_accuracy']['records'],len(holdout))
        self.assertEqual(scopes['holdout']['single_position_accuracy']['records'],int(single[holdout].sum()))
        # A valid secondary MF label counts under any-listed scoring.
        self.assertEqual(scopes['cv']['any_position_accuracy']['always_mf_correct'],int(positions.map(lambda p:'MF' in p).sum()))
        self.assertEqual(scopes['cv']['primary_accuracy']['always_mf_correct'],int(frame.primary_label.eq('MF').sum()))


class InterpretationBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.driver=sync_playwright().start()
        cls.browser=cls.driver.chromium.launch(channel='chrome',headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close();cls.driver.stop()

    def setUp(self):
        self.errors=[];self.requests=[]
        self.page=self.browser.new_page(viewport={'width':1280,'height':1000})
        self.page.on('pageerror',lambda e:self.errors.append(str(e)))
        self.page.on('request',lambda r:self.requests.append(r.url) if r.url.startswith(('http:','https:')) else None)
        self.page.route(re.compile('^https?://'),lambda r:r.abort())
        self.page.goto((SITE/'index.html').as_uri())
        self.page.wait_for_selector('#model-score-meaning')

    def tearDown(self):
        self.page.close()
        self.assertEqual(self.errors,[])
        self.assertEqual(self.requests,[])

    def test_default_score_has_literal_counts_error_reduction_and_paired_changes(self):
        page=self.page
        row=counts();a,b,n=row['baseline_correct'],row['advanced_correct'],row['records']
        expect(page.locator('#model-score-meaning')).to_have_text(f'{b:,} / {n:,} correct')
        expect(page.locator('#model-score-meaning')).to_have_attribute('aria-label',f'{b:,} of {n:,} records matched at least one listed position; {n-b:,} did not.')
        expect(page.locator('#reading-highlights')).to_contain_text(f'+{b-a:,}')
        expect(page.locator('#reading-highlights')).to_contain_text(f'{100*(b-a)/(n-a):.1f}%')
        expect(page.locator('#reading-errors')).to_be_hidden()
        expect(page.locator('#reading-change')).to_contain_text(f'{b-a:,} more matching predictions')
        expect(page.locator('#reading-errors')).to_contain_text(f'{100*(b-a)/n:.1f} percentage points')
        expect(page.locator('#reading-errors')).to_contain_text(f'{100*(b-a)/(n-a):.1f}% fewer mismatches')
        page.get_by_text('Class balance, position breakdown and remaining errors',exact=True).click()
        expect(page.locator('#reading-transitions')).to_contain_text(f"corrects {row['corrected']:,} baseline mismatches and introduces {row['newly_mismatched']:,} new mismatches")
        reference=COUNTS['evaluations']['cv']['any_position_accuracy']
        expect(page.locator('#reading-reference')).to_contain_text(f"{reference['always_mf_correct']:,} of {n:,}")
        expect(page.locator('#reading-position-rows tr')).to_have_count(3)

    def test_metric_and_holdout_changes_update_denominators_and_scoring_example(self):
        page=self.page
        page.locator('#model-metric').select_option('primary_accuracy')
        expect(page.locator('#model-score-meaning')).to_contain_text(fraction_text(metric='primary_accuracy'))
        expect(page.locator('#reading-example')).to_contain_text('mismatch because MF is first')
        page.locator('#model-metric').select_option('single_position_accuracy')
        expect(page.locator('#model-score-meaning')).to_contain_text(fraction_text(metric='single_position_accuracy'))
        expect(page.locator('#reading-example')).to_contain_text('excluded because it has two labels')
        page.get_by_role('button',name='Group holdout',exact=True).click()
        expect(page.locator('#model-score-meaning')).to_contain_text(fraction_text(evaluation='holdout',metric='single_position_accuracy'))
        expect(page.locator('#reading-evaluation')).to_contain_text('additional view rather than an independent replication')
        expect(page.locator('#reading-breakdown')).to_be_hidden()
        page.get_by_role('button',name='5-fold CV',exact=True).click()
        expect(page.locator('#model-score-meaning')).to_contain_text(fraction_text(metric='single_position_accuracy'))

    def test_model_selection_by_chart_keeps_explanations_in_sync(self):
        page=self.page
        page.wait_for_selector('#model-chart .barlayer')
        markers=page.locator('#model-chart .barlayer .point path')
        self.assertEqual(markers.count(),6)
        markers.nth(0).click(force=True)
        expect(page.locator('#reading-scope')).to_have_text('Linear regression · 5-fold CV')
        expect(page.locator('#model-score-meaning')).to_contain_text(fraction_text(kind='linear'))
        page.locator('#model-select').select_option('neural')
        expect(page.locator('#reading-scope')).to_have_text('Neural network · 5-fold CV')
        expect(page.locator('#model-score-meaning')).to_contain_text(fraction_text(kind='neural'))

    def test_tuning_explains_macro_f1_balanced_accuracy_and_small_accuracy_leads(self):
        page=self.page
        n=DISPLAY['cohort']['comparison_records']
        neural=next(r for r in DISPLAY['tuning']['summary'] if r['model']=='neural')
        after=round(neural['nested_tuned_accuracy']*n);before=round(neural['fixed_accuracy']*n)
        expect(page.locator('#tuning-reading')).to_contain_text(f'{after:,} / {n:,}')
        change=after-before
        expected=f"{'+' if change>=0 else '−'}{abs(change):,}"
        expect(page.locator('#tuning-reading strong')).to_have_text(expected)
        expect(page.locator('#tuning-metric-definition')).to_be_hidden()
        page.locator('#tuning-metric').select_option('macro_f1')
        expect(page.locator('#tuning-metric-definition')).to_contain_text('cannot be read as a percentage of correct predictions')
        expect(page.locator('#tuning-reading strong')).to_have_text(f"{neural['tuned_macro_f1']-neural['fixed_macro_f1']:+.3f}")
        page.locator('#tuning-metric').select_option('balanced_accuracy')
        expect(page.locator('#tuning-metric-definition')).to_contain_text('giving each class equal weight')
        expect(page.locator('#tuning-reading')).to_contain_text('equal class weight')
        page.locator('#tuning-metric').select_option('accuracy')
        page.locator('#tuning-model').select_option('linear')
        for kind in ['linear','logistic']:
            page.locator('#tuning-model').select_option(kind)
            row=next(r for r in DISPLAY['tuning']['summary'] if r['model']==kind)
            change=round(row['nested_tuned_accuracy']*n)-round(row['fixed_accuracy']*n)
            expected=f"{'+' if change>=0 else '−'}{abs(change):,}"
            expect(page.locator('#tuning-reading strong')).to_have_text(expected)

    def test_both_editions_remain_readable_offline_on_mobile_and_desktop(self):
        for edition in ['index.html','visual.html']:
            self.page.goto((SITE/edition).as_uri())
            expect(self.page.locator('#model-score-meaning')).to_contain_text(fraction_text())
            self.page.get_by_text('Class balance, position breakdown and remaining errors',exact=True).click()
            for width in [320,390,768,1280]:
                self.page.set_viewport_size({'width':width,'height':1000})
                self.page.wait_for_function('document.documentElement.scrollWidth<=innerWidth')
                self.assertTrue(self.page.locator('#model-reading').evaluate('(e)=>e.getBoundingClientRect().right<=innerWidth'))


if __name__=='__main__':unittest.main()
