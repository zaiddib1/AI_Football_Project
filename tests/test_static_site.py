"""Check the static slide companion against saved evidence and real browser interactions.

Uses local Chrome, blocks HTTP(S), and opens file:// to verify the portable offline copy.
"""
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import unittest

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
DATA = json.loads((SITE / 'downloads/explorer-data.json').read_text())


class StaticSiteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(channel='chrome', headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.errors = []
        self.network = []
        self.page = self.browser.new_page(viewport={'width': 1280, 'height': 960}, reduced_motion='reduce', accept_downloads=True)
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.page.on('request', lambda request: self.network.append(request.url) if request.url.startswith(('http:', 'https:')) else None)
        self.page.route(re.compile(r'^https?://'), lambda route: route.abort())
        self.page.goto((SITE / 'index.html').as_uri())
        self.page.wait_for_selector('#model-chart .main-svg')

    def tearDown(self):
        self.page.close()
        self.assertEqual(self.errors, [], 'JavaScript errors')
        self.assertEqual(self.network, [], 'The static page should not request external resources')

    def view(self, name):
        self.page.get_by_role('tab', name=name, exact=True).click()

    def wait_map(self, count):
        # These assertions verify the preserved CSV experiment, selected explicitly.
        self.page.locator('#styles-source').select_option('original')
        self.page.wait_for_function('expected => {const p=document.getElementById("style-map"); return p.data && p.data.filter(t=>t.name!=="Selected player").reduce((n,t)=>n+t.x.length,0) === expected;}', arg=count)

    def test_display_data_and_downloads_match_saved_evidence(self):
        self.assertEqual(len(DATA['models']), 3)
        self.assertEqual(len(DATA['benchmark']['rows']), 8)
        self.assertEqual(len(DATA['players']), 1484)
        self.assertEqual(len({p['source_row'] for p in DATA['players']}), len(DATA['players']))
        self.assertNotEqual(DATA['meta']['style_records'], DATA['cohort']['comparison_records'])
        for path, expected_hash in DATA['provenance'].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), expected_hash, path)
        for model in DATA['models']:
            saved = json.loads((ROOT / DATA['meta']['position_model_directory'] / model['id'] / 'results.json').read_text())
            self.assertEqual(model['result'], saved)
        for link in self.page.locator('a[download]').all():
            self.assertTrue((SITE / link.get_attribute('href')).is_file())
        self.assertEqual((SITE / 'downloads/player-styles.csv').read_bytes(),
                         (ROOT / 'results/player_styles/player_style_assignments.csv').read_bytes())

    def test_accuracy_controls_show_the_correct_measure_and_holdout(self):
        page = self.page
        default = next(m for m in DATA['models'] if m['id'] == 'logistic')['result']['arms']['Baseline + advanced']['cv']['any_position_accuracy']
        expect(page.locator('#selected-score')).to_have_text(f'{100 * default:.1f}%')
        for model in DATA['models']:
            page.locator('#model-select').select_option(model['id'])
            for metric in ['any_position_accuracy', 'primary_accuracy', 'single_position_accuracy']:
                page.locator('#model-metric').select_option(metric)
                expected = model['result']['arms']['Baseline + advanced']['cv'][metric]
                expect(page.locator('#selected-score')).to_have_text(f'{100 * expected:.1f}%')
        page.get_by_role('button', name='Group holdout', exact=True).click()
        selected = next(m for m in DATA['models'] if m['id'] == page.locator('#model-select').input_value())
        metric = page.locator('#model-metric').input_value()
        expected = selected['result']['arms']['Baseline + advanced']['holdout'][metric]
        expect(page.locator('#selected-score')).to_have_text(f'{100 * expected:.1f}%')
        expect(page.locator('#model-metric-note')).to_contain_text('player-group holdout')
        expect(page.locator('#reading-evaluation')).to_contain_text('rather than an independent replication')
        expect(page.locator('#model-table tbody tr')).to_have_count(3)

    def test_runtime_filters_and_configuration_inspection(self):
        page = self.page
        self.view('Accuracy & time')
        page.wait_for_selector('#runtime-chart .scatterlayer')
        expect(page.locator('#runtime-inspect option')).to_have_count(8)
        page.locator('#runtime-cap').select_option('500')
        expect(page.locator('#runtime-inspect option')).to_have_count(6)
        self.assertNotIn('1,500 cap', page.locator('#runtime-inspect').inner_text())
        page.locator('#runtime-inspect').select_option('neural|Baseline|500')
        expect(page.locator('#runtime-name')).to_have_text('Neural network · 500 cap')
        reference = next(r for r in DATA['benchmark']['rows'] if r['model']=='neural' and r['arm']=='Baseline' and r['max_iter']==500)
        expect(page.locator('#runtime-score')).to_have_text(f"{100 * reference['cv_accuracy']:.1f}%")
        expect(page.locator('#runtime-warning')).to_contain_text('reached the iteration cap')
        page.locator('#runtime-time').select_option('median_predict_seconds')
        expect(page.locator('#runtime-time-label')).to_have_text('prediction time only')
        page.locator('#runtime-metric').select_option('first_listed_cv_accuracy')
        expect(page.locator('#runtime-score')).to_have_text(f"{100 * reference['first_listed_cv_accuracy']:.1f}%")
        # Real Plotly marker click, in addition to the accessible select control.
        markers = page.locator('#runtime-chart .scatterlayer .points path.point')
        expect(markers).to_have_count(6)
        markers.nth(0).click(force=True)
        expect(page.locator('#runtime-name')).to_have_text('Linear regression')

    def test_style_filters_profile_empty_state_reset_and_csv_export(self):
        page = self.page
        self.view('Player styles')
        self.wait_map(1484)
        page.locator('#player-search').fill('Pedri')
        self.wait_map(1)
        expect(page.locator('.player-name')).to_have_text('Pedri')
        page.locator('#league-filter').select_option('eng Premier League')
        self.wait_map(0)
        expect(page.locator('#empty-map')).to_be_visible()
        expect(page.locator('#profile-chart')).to_be_hidden()
        expect(page.locator('#download-players')).to_be_disabled()
        page.get_by_role('button', name='Reset filters', exact=True).click()
        self.wait_map(1484)
        page.locator('#position-filter').select_option('MF')
        page.locator('#style-filter').select_option('2')
        page.locator('#league-filter').select_option('eng Premier League')
        expected = [p for p in DATA['players'] if p['official_position'] == 'MF' and p['cluster'] == 2 and p['Comp'] == 'eng Premier League']
        self.wait_map(len(expected))
        page.locator('#minutes-filter').press('End')
        maximum = int(page.locator('#minutes-filter').input_value())
        self.wait_map(len([p for p in expected if p['Min'] >= maximum]))
        page.locator('#minutes-filter').press('Home')
        self.wait_map(len(expected))
        page.locator('#map-color').select_option('position')
        page.locator('#map-layout').select_option('50')
        page.wait_for_function('document.getElementById("style-map").layout.uirevision === "50"')
        coordinate = page.evaluate('document.getElementById("style-map").data.find(t=>t.name==="MF").x[0]')
        self.assertAlmostEqual(coordinate, expected[0]['umap_50_neighbors_1'], places=9)
        expect(page.locator('#map-legend')).to_contain_text('Midfielder')
        with page.expect_download() as event:
            page.get_by_role('button', name='Download visible players', exact=True).click()
        downloaded = list(csv.DictReader(io.StringIO(Path(event.value.path()).read_text(encoding='utf-8-sig'))))
        self.assertEqual({int(r['source_row']) for r in downloaded}, {p['source_row'] for p in expected})
        self.assertTrue(all(r['Pos'].startswith('MF') for r in downloaded))
        first = page.locator('#player-list button').nth(0)
        first.click()
        expect(first).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('#profile-chart .barlayer')).to_be_visible()

    def test_map_point_selection_and_methods_keyboard(self):
        page = self.page
        self.view('Player styles')
        self.wait_map(1484)
        expect(page.locator('.player-name')).to_have_text('Pedri')
        points = page.locator('#style-map .scatterlayer .points path.point')
        expect(points).to_have_count(1485)
        points.nth(0).click(force=True)
        expect(page.locator('.player-name')).not_to_have_text('Pedri')
        page.get_by_role('button', name='Methods & data', exact=True).click()
        expect(page.get_by_role('dialog')).to_be_visible()
        expect(page.locator('#methods-exclusions')).to_contain_text('1,268')
        page.keyboard.press('Escape')
        expect(page.get_by_role('dialog')).to_be_hidden()
        page.get_by_role('tab', name='Player styles', exact=True).focus()
        page.keyboard.press('Home')
        expect(page.get_by_role('tab', name='Position models', exact=True)).to_have_attribute('aria-selected', 'true')

    def test_offline_mobile_tablet_and_desktop_have_no_page_overflow(self):
        page = self.page
        for width in [320, 390, 768, 1280]:
            page.set_viewport_size({'width': width, 'height': 900})
            for name in ['Position models', 'Accuracy & time', 'Player styles', 'Player stories']:
                self.view(name)
                page.wait_for_function('document.documentElement.scrollWidth <= window.innerWidth', timeout=5000)
                self.assertLessEqual(page.evaluate('document.documentElement.scrollWidth'), width)

    def test_fifteen_case_studies_match_their_source_and_held_out_predictions(self):
        cases = DATA['case_studies']
        self.assertEqual(len(cases), 15)
        self.assertEqual(len({c['source_row'] for c in cases}), 15)
        players = {p['source_row']:p for p in DATA['players']}
        self.assertEqual(len({players[c['source_row']]['Comp'] for c in cases}), 5)
        self.assertEqual(len({players[c['source_row']]['cluster'] for c in cases}), 5)
        for case in cases:
            source = players[case['source_row']]
            self.assertEqual(case['name'], source['Player'])
            self.assertEqual(case['club'], source['Squad'])
            for stat in case['highlights']:
                self.assertAlmostEqual(stat['value'], source[stat['key']], places=8)
            for model in case['predictions']:
                for arm in ['baseline','advanced','tuned']:
                    prediction = model[arm]
                    self.assertEqual(prediction['correct'], prediction['label'] in case['official_positions'])
        vitinha = next(c for c in cases if c['id']=='vitinha')
        self.assertEqual(vitinha['club'],'Paris SG')
        self.assertEqual(vitinha['source_row'],2200)
        hakimi = next(c for c in cases if c['id']=='hakimi')
        self.assertEqual(hakimi['official_positions'],['DF'])
        self.assertEqual({m['model'] for m in hakimi['predictions']}, {'linear','logistic','neural'})

    def test_case_search_comparison_and_map_handoff_work_offline(self):
        page = self.page
        self.view('Player stories')
        expect(page.locator('.case-card')).to_have_count(15)
        page.locator('#case-theme').select_option('Feature blind spots')
        expect(page.locator('.case-card')).to_have_count(4)
        page.locator('#case-search').fill('Vitinha')
        expect(page.locator('.case-card')).to_have_count(1)
        page.get_by_role('button',name='Read case study: Vitinha',exact=True).click()
        expect(page.locator('#case-dialog')).to_be_visible()
        expect(page.locator('#case-dialog-club')).to_contain_text('Paris SG')
        expect(page.locator('#case-profile-chart .barlayer')).to_be_visible()
        expect(page.locator('#case-prediction-table tbody tr')).to_have_count(3)
        page.locator('#case-compare').select_option('bastoni')
        expect(page.locator('#case-contrast-title')).to_have_text('Vitinha & Alessandro Bastoni')
        page.locator('#case-open-map').click()
        self.wait_map(1484)
        expect(page.locator('#case-dialog')).to_be_hidden()
        expect(page.locator('.player-name')).to_have_text('Vitinha')
        expect(page.locator('#player-profile')).to_contain_text('Paris SG')

    def test_case_deep_link_and_dialog_on_mobile(self):
        page = self.page
        page.set_viewport_size({'width':390,'height':844})
        page.goto((SITE/'index.html').as_uri()+'#case/hakimi')
        expect(page.locator('#case-title')).to_have_text('Achraf Hakimi')
        expect(page.locator('#case-dialog')).to_be_visible()
        page.wait_for_selector('#case-profile-chart .barlayer')
        hakimi = next(c for c in DATA['case_studies'] if c['id']=='hakimi')
        mismatches = sum(not m[arm]['correct'] for m in hakimi['predictions'] for arm in ['baseline','advanced','tuned'])
        expect(page.locator('#case-prediction-table .prediction-miss')).to_have_count(mismatches)
        self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
        self.assertTrue(page.locator('#case-dialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth'))
        page.keyboard.press('Escape')
        expect(page.locator('#case-dialog')).to_be_hidden()
        for image in page.locator('img').all():
            self.assertTrue(image.evaluate('(i)=>i.complete && i.naturalWidth>0'))

    def test_disclosures_keep_exact_results_and_configuration_available(self):
        page = self.page
        page.get_by_text('View exact results', exact=True).click()
        expect(page.locator('#model-table')).to_be_visible()
        page.get_by_text('Model configuration', exact=True).click()
        page.locator('#fixed-configuration-guide .configuration-exact > summary').click()
        expect(page.locator('#model-parameters')).to_be_visible()
        page.locator('#model-select').select_option('neural')
        expected = DATA['configurations']['neural']['parameters'][0]
        expect(page.locator('#model-parameters')).to_contain_text(expected)
        page.get_by_text('Final model configuration', exact=True).click()
        page.locator('#tuned-configuration-guide .configuration-exact > summary').click()
        expect(page.locator('#tuning-config')).to_be_visible()

    def test_nested_tuning_scores_controls_and_costs_match_the_evidence(self):
        page = self.page
        self.assertIn('tuning', DATA)
        expect(page.locator('#tuning-section')).to_be_visible()
        self.assertEqual(sum(DATA['tuning']['candidate_counts'].values()), 328)
        for row in DATA['tuning']['summary']:
            page.locator('#tuning-model').select_option(row['model'])
            expect(page.locator('#tuning-selected-score')).to_have_text(f"{100 * row['nested_tuned_accuracy']:.1f}%")
            if row['nested_tuned_accuracy'] < row['fixed_accuracy']:
                expect(page.locator('#tuning-gain')).to_contain_text('-')
                expect(page.locator('#tuning-gain')).to_have_class(re.compile('loss'))
            page.locator('#tuning-metric').select_option('macro_f1')
            expect(page.locator('#tuning-selected-score')).to_have_text(f"{row['tuned_macro_f1']:.3f}")
            page.locator('#tuning-metric').select_option('accuracy')
        expect(page.locator('#tuning-cost-table tbody tr')).to_have_count(3)
        expect(page.locator('#tuning-description')).to_contain_text('5,904')
        expect(page.locator('#tuning-cost-note')).to_contain_text('different scopes')


if __name__ == '__main__':
    unittest.main()
