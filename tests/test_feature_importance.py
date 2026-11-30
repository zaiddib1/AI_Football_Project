"""Check attribution units, saved-fold fidelity and the offline importance views."""
import hashlib
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import sys
from threading import Thread
import unittest

import joblib
import numpy as np
import pandas as pd
from playwright.sync_api import expect, sync_playwright
from threadpoolctl import threadpool_limits

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from analyze_feature_importance import shuffle_importance, pool_permutations

SITE=ROOT/'site'
DISPLAY=json.loads((SITE/'downloads/feature-importance/feature-importance.json').read_text())
RUN=ROOT/DISPLAY['source_directory']


class ImportanceEvidenceTests(unittest.TestCase):
    def test_signed_heatmaps_reproduce_one_sd_changes_in_the_saved_models(self):
        features=[f['key'] for f in DISPLAY['features']]
        for version in ['fixed','tuned']:
            folder=ROOT/DISPLAY['analysis']['models_directory' if version=='fixed' else 'search_directory']
            name='advanced_pipeline.joblib' if version=='fixed' else 'selected_pipeline.joblib'
            for kind in ['linear','logistic']:
                pipeline=joblib.load(folder/kind/name)
                median=pipeline.named_steps['simpleimputer'].statistics_
                scale=pipeline.named_steps['standardscaler'].scale_
                base=pd.DataFrame([median],columns=features)
                changed=pd.DataFrame(np.tile(median,(len(features),1))+np.diag(scale),columns=features)
                transformed=pipeline[:-1].transform(changed)
                center=pipeline[:-1].transform(base)
                model=pipeline[-1]
                if kind=='linear':
                    delta=model.predict(transformed)-model.predict(center)
                else:
                    delta=model.decision_function(transformed)-model.decision_function(center)
                    delta-=delta.mean(axis=1,keepdims=True)
                    np.testing.assert_allclose(delta.sum(axis=1),0,atol=1e-12)
                np.testing.assert_allclose(delta,DISPLAY['coefficients'][version][kind]['matrix'],atol=1e-12)

    def test_every_neural_fold_matches_archived_predictions_and_excludes_test_players(self):
        manifest=DISPLAY['analysis']
        model_root=ROOT/manifest['models_directory'];search_root=ROOT/manifest['search_directory']
        frame=pd.read_csv(model_root/'comparison_dataset.csv')
        splits=json.loads((search_root/'split_manifest.json').read_text())
        saved=pd.read_csv(search_root/'neural/out_of_fold_predictions.csv')
        for version,arm in [('fixed','Fixed advanced'),('tuned','Nested tuned')]:
            expected=saved.loc[saved.arm.eq(arm)].reset_index(drop=True)
            seen=[]
            for fold in splits['outer']:
                tr,te=fold['train_rows'],fold['test_rows'];seen.extend(te)
                self.assertFalse(set(frame.source_player_id.iloc[tr])&set(frame.source_player_id.iloc[te]))
                pipeline=joblib.load(RUN/f"{version}-fold-{fold['fold']}"/'pipeline.joblib')
                self.assertEqual(list(pipeline[-1].classes_),[0,1,2])
                with threadpool_limits(limits=1):
                    actual=pipeline.predict_proba(frame[manifest['features']].to_numpy()[te])
                np.testing.assert_allclose(actual,expected[['p_DF','p_MF','p_FW']].to_numpy()[te],rtol=1e-9,atol=1e-9)
            self.assertEqual(sorted(seen),list(range(len(frame))))
        for path,expected in manifest['input_sha256'].items():
            self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),expected)

    def test_pooled_shuffle_uncertainty_and_accuracy_are_reproducible_from_counts(self):
        repeats=pd.read_csv(RUN/'neural-permutation-repeats.csv')
        self.assertEqual(len(repeats),2*5*20*23)
        self.assertFalse(repeats.duplicated(['version','fold','feature_index','repeat']).any())
        features=DISPLAY['analysis']['features']
        for version in ['fixed','tuned']:
            table=repeats[repeats.version.eq(version)]
            recalculated=pool_permutations(table,features)
            for actual,expected in zip(recalculated,DISPLAY['neural'][version]['features']):
                self.assertEqual(actual['feature'],expected['feature'])
                for key in ['mean_drop_pp','shuffle_std_pp','fold_std_pp']:
                    self.assertAlmostEqual(actual[key],expected[key],places=12)
            counts=table[table.feature_index.eq(0)&table.repeat.eq(0)]
            self.assertEqual(int(counts.records.sum()),1243)
            self.assertAlmostEqual(counts.baseline_correct.sum()/counts.records.sum(),DISPLAY['neural'][version]['baseline_accuracy'])

    def test_permutation_ignores_unused_columns_and_accepts_alternative_labels(self):
        class Predictor:
            def predict_proba(self,X):
                return np.column_stack([1-X[:,0],X[:,0],np.zeros(len(X))])
        rng=np.random.default_rng(42)
        X=np.column_stack([np.tile([0.,1.],60),rng.normal(size=120)])
        valid=np.eye(3,dtype=bool)[X[:,0].astype(int)]
        result=shuffle_importance(Predictor(),X,valid,10,42,1)
        self.assertTrue(result[result.feature_index.eq(1)].drop_pp.eq(0).all())
        self.assertGreater(result[result.feature_index.eq(0)].drop_pp.mean(),30)
        valid[:,:2]=True
        alternative=shuffle_importance(Predictor(),X,valid,2,42,1)
        self.assertTrue(alternative.drop_pp.eq(0).all())


class ImportanceBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.driver=sync_playwright().start()
        cls.browser=cls.driver.chromium.launch(channel='chrome',headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close();cls.driver.stop()

    def test_both_editions_show_the_saved_matrices_and_all_neural_error_bars_offline(self):
        for edition in ['index.html','visual.html']:
            page=self.browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
            errors=[];external=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('request',lambda r:external.append(r.url) if r.url.startswith(('http:','https:')) else None)
            page.route(re.compile('^https?://'),lambda r:r.abort())
            try:
                page.goto((SITE/edition).as_uri()+'#importance')
                expect(page.locator('#tab-importance')).to_have_attribute('aria-selected','true')
                for version in ['fixed','tuned']:
                    page.locator('#importance-version').select_option(version)
                    for kind in ['linear','logistic','neural']:
                        page.locator('#importance-model').select_option(kind)
                        expected=DISPLAY['coefficients'][version][kind]['matrix'] if kind!='neural' else None
                        if kind!='neural':
                            page.wait_for_function("document.getElementById('importance-chart').data?.[0]?.type==='heatmap'")
                            matrix=page.locator('#importance-chart').evaluate('(e)=>e.data[0].z')
                            np.testing.assert_allclose(matrix,expected)
                        else:
                            page.wait_for_function("document.getElementById('importance-chart').data?.[0]?.type==='bar'")
                            actual=page.locator('#importance-chart').evaluate('(e)=>[e.data[0].x,e.data[0].error_x.array]')
                            order=sorted(DISPLAY['neural'][version]['features'],key=lambda r:r['mean_drop_pp'])
                            np.testing.assert_allclose(actual[0],[r['mean_drop_pp'] for r in order])
                            np.testing.assert_allclose(actual[1],[r['shuffle_std_pp'] for r in order])
                            expect(page.locator('#importance-insights')).to_contain_text('Clearances')
                        suffix='permutation' if kind=='neural' else 'heatmap'
                        expect(page.locator('#importance-png')).to_have_attribute('href',f'downloads/feature-importance/{kind}-{version}-{suffix}.png')
                # file:// browsers may open linked images; check every offline target.
                for link in ['importance-png','importance-pdf']:
                    path=SITE/page.locator('#'+link).get_attribute('href')
                    self.assertTrue(path.is_file())
                for width in [320,390,768,1440]:
                    page.set_viewport_size({'width':width,'height':1000})
                    page.wait_for_function('document.documentElement.scrollWidth<=innerWidth')
                self.assertEqual(errors,[]);self.assertEqual(external,[])
            finally:
                page.close()

    def test_graph_download_works_when_the_site_is_served_over_http(self):
        class QuietHandler(SimpleHTTPRequestHandler):
            def log_message(self,*args):
                pass
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(SITE)))
        thread=Thread(target=server.serve_forever,daemon=True);thread.start()
        page=self.browser.new_page(accept_downloads=True)
        try:
            page.goto(f'http://127.0.0.1:{server.server_port}/#importance')
            page.wait_for_selector('#importance-chart .heatmaplayer')
            with page.expect_download() as downloaded:
                page.locator('#importance-png').click()
            self.assertTrue(Path(downloaded.value.path()).read_bytes().startswith(b'\x89PNG'))
        finally:
            page.close();server.shutdown();server.server_close();thread.join()


if __name__=='__main__':unittest.main()
