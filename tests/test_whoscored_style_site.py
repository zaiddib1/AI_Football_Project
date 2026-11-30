"""Exercise the new map and source selector offline in local Chrome."""
import csv
import io
import json
from pathlib import Path
import re
import unittest

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT/'site'


class WhoScoredStyleSiteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.driver=sync_playwright().start()
        cls.browser=cls.driver.chromium.launch(channel='chrome',headless=True)
        cls.records=json.loads((SITE/'assets/whoscored-styles-data.js').read_text().split(' = ',1)[1].rsplit(';',1)[0])

    @classmethod
    def tearDownClass(cls):
        cls.browser.close();cls.driver.stop()

    def setUp(self):
        self.errors=[];self.requests=[]
        self.page=self.browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
        self.page.on('pageerror',lambda e:self.errors.append(str(e)))
        self.page.on('request',lambda r:self.requests.append(r.url) if r.url.startswith(('http:','https:')) else None)
        self.page.route(re.compile('^https?://'),lambda r:r.abort())

    def tearDown(self):
        self.page.close()
        self.assertEqual(self.errors,[])
        self.assertEqual(self.requests,[])

    def open_map(self,path=None):
        self.page.goto((path or SITE/'whoscored-styles.html').as_uri())
        self.page.wait_for_function('document.getElementById("ws-map").data?.length > 0')

    def wait_count(self,count):
        self.page.wait_for_function('n => document.getElementById("ws-map").data?.filter(t=>t.name!=="Selected").reduce((s,t)=>s+t.x.length,0)===n',arg=count)

    def test_filters_player_profile_layout_units_and_download(self):
        page=self.page;self.open_map();self.wait_count(1542)
        expect(page.locator('#ws-summary')).to_contain_text('21 statistics')
        page.locator('#ws-search').fill('Pedri');self.wait_count(1)
        expect(page.locator('#ws-player')).to_have_text('Pedri')
        page.get_by_text('All statistics and assignment stability',exact=True).click()
        expect(page.locator('#ws-rates tr')).to_have_count(21)
        expect(page.locator('#ws-rates tr').filter(has_text='Pass completion')).to_contain_text('%')
        page.locator('#ws-layout').select_option('50')
        page.wait_for_function('document.getElementById("ws-map").layout.uirevision === "50"')
        expected=next(p for p in self.records['players'] if p['Player']=='Pedri')
        coordinate=page.evaluate('document.getElementById("ws-map").data.find(t=>t.x.length>0).x[0]')
        self.assertAlmostEqual(coordinate,expected['umap_50_1'],places=8)
        with page.expect_download() as event:page.locator('#ws-download').click()
        data=list(csv.DictReader(io.StringIO(Path(event.value.path()).read_text(encoding='utf-8-sig'))))
        self.assertEqual(len(data),1);self.assertEqual(data[0]['record_id'],expected['record_id'])
        self.assertAlmostEqual(float(data[0]['key_passes_p90']),expected['key_passes_p90'])
        page.locator('#ws-league').select_option('eng Premier League');self.wait_count(0)
        expect(page.locator('#ws-empty')).to_be_visible()
        expect(page.locator('#ws-player')).to_have_text('No matching player')
        page.locator('#ws-reset').click();self.wait_count(1542)
        page.locator('#ws-position').select_option('DF')
        expected_count=sum(p['official_position']=='DF' for p in self.records['players'])
        self.wait_count(expected_count)
        page.locator('#ws-color').select_option('position')
        page.wait_for_function('document.getElementById("ws-map").data[0].name==="DF"')
        page.locator('#ws-player-list button').first.click()
        expect(page.locator('#ws-player-meta')).to_contain_text('DF')

    def test_both_site_editions_default_to_new_fit_and_preserve_case_handoff(self):
        for edition in ['index.html','visual.html']:
            page=self.page;page.goto((SITE/edition).as_uri()+'#styles')
            expect(page.locator('#styles-source')).to_have_value('whoscored')
            frame=page.frame_locator('#whoscored-style-frame')
            expect(frame.locator('#ws-count')).to_have_text('1,542 of 1,542 player–club records')
            expect(page.locator('#original-style-view')).to_be_hidden()
            page.locator('#styles-source').select_option('original')
            expect(page.locator('#original-style-view')).to_be_visible()
            expect(page.locator('#whoscored-style-view')).to_be_hidden()
            page.locator('#styles-source').select_option('whoscored')
            page.get_by_role('tab',name='Player stories',exact=True).click()
            page.get_by_role('button',name='Read case study: Pedri',exact=True).click()
            page.locator('#case-open-map').click()
            expect(page.locator('#styles-source')).to_have_value('original')
            expect(page.locator('.player-name')).to_have_text('Pedri')

    def test_standalone_export_runs_offline_and_diagnostics_are_available(self):
        self.open_map(ROOT/'results/player_styles_whoscored/player_styles_umap.html')
        self.wait_count(1542)
        self.page.get_by_text('Compare standardized cluster profiles',exact=True).click()
        self.page.wait_for_selector('#ws-heatmap .heatmaplayer')
        expect(self.page.locator('#ws-style-cards article')).to_have_count(5)
        self.assertEqual(self.page.locator('#ws-feature-flow').evaluate('(e)=>e.data[0].link.value.reduce((a,b)=>a+b,0)'),1542)
        expect(self.page.locator('#ws-method-details')).to_be_hidden()
        self.page.get_by_text('Sample exclusions, reliability and reproduction',exact=True).click()
        expect(self.page.locator('#ws-method-details tr').filter(has_text='Exposure mismatches')).to_contain_text('27')
        expect(self.page.locator('#ws-method-details')).to_contain_text('k=2')

    def test_new_map_has_no_horizontal_overflow_at_mobile_and_desktop_sizes(self):
        self.open_map()
        for width in [320,390,768,1440]:
            self.page.set_viewport_size({'width':width,'height':1000})
            self.page.wait_for_function('document.documentElement.scrollWidth<=innerWidth')
            self.assertTrue(self.page.evaluate('document.documentElement.scrollWidth<=innerWidth'))


if __name__=='__main__':unittest.main()
