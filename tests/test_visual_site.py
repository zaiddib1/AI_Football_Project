"""Verify the separate visual edition, including its local imagery and case dialogs."""
from pathlib import Path
import json
import hashlib
import re
import unittest

from playwright.sync_api import sync_playwright, expect

SITE = Path(__file__).resolve().parents[1]/'site'


class VisualEditionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.driver=sync_playwright().start()
        cls.browser=cls.driver.chromium.launch(channel='chrome',headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close();cls.driver.stop()

    def setUp(self):
        self.errors=[];self.requests=[]
        self.page=self.browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
        self.page.on('pageerror',lambda e:self.errors.append(str(e)))
        self.page.on('request',lambda r:self.requests.append(r.url) if r.url.startswith(('http:','https:')) else None)
        self.page.route(re.compile('^https?://'),lambda r:r.abort())
        self.page.goto((SITE/'visual.html').as_uri())
        self.page.wait_for_selector('#model-chart .main-svg')

    def tearDown(self):
        self.page.close()
        self.assertEqual(self.errors,[])
        self.assertEqual(self.requests,[])

    def test_local_photos_icons_and_fifteen_stories(self):
        photo=self.page.locator('.photo-scene img')
        self.assertTrue(photo.evaluate('(i)=>i.complete&&i.naturalWidth>0'))
        self.assertLess(photo.bounding_box()['width'],900)
        expect(self.page.locator('.tabs .icon')).to_have_count(5)
        self.page.get_by_role('tab',name='Player stories',exact=True).click()
        expect(self.page.locator('.case-card')).to_have_count(15)
        expect(self.page.locator('.case-avatar')).to_have_count(15)
        for credit in json.loads((SITE/'assets/photos/credits.json').read_text()):
            self.assertEqual(hashlib.sha256((SITE/'assets/photos'/credit['file']).read_bytes()).hexdigest(),credit['sha256'])

    def test_comparison_and_map_link(self):
        self.page.get_by_role('tab',name='Player stories',exact=True).click()
        self.page.get_by_role('button',name='Read case study: Achraf Hakimi',exact=True).click()
        expect(self.page.locator('#case-dialog')).to_be_visible()
        self.page.wait_for_selector('#case-profile-chart .barlayer')
        self.page.locator('#case-compare').select_option('vandijk')
        expect(self.page.locator('#case-contrast-title')).to_have_text('Achraf Hakimi & Virgil van Dijk')
        self.page.locator('#case-open-map').click()
        expect(self.page.locator('.player-name')).to_have_text('Achraf Hakimi')

    def test_mobile_deep_link_and_no_overflow(self):
        self.page.set_viewport_size({'width':390,'height':844})
        self.page.goto((SITE/'visual.html').as_uri()+'#case/pedri')
        expect(self.page.locator('#case-title')).to_have_text('Pedri')
        self.page.wait_for_selector('#case-profile-chart .barlayer')
        self.assertTrue(self.page.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        self.assertTrue(self.page.locator('#case-dialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth'))
        self.page.keyboard.press('Escape')
        expect(self.page.locator('#case-dialog')).to_be_hidden()


if __name__=='__main__':unittest.main()
