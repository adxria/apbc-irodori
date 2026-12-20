/**
 * ExtendScript sent to After Effects.
 *
 * Both scripts are ES3 (ExtendScript has no JSON, let or arrow functions)
 * and carry their data as a literal. Non-ASCII characters are escaped so the
 * scripts read the same whatever encoding After Effects assumes.
 */

import type { Stack } from '../grade/stack';

export const LAYER_TAG = { match: 'irodori:match', tone: 'irodori:tone' } as const;

export interface SendPayload {
  stack: Stack;
  /** Palette swatches added as Color Controls on the Match layer. */
  swatches: { name: string; rgb: [number, number, number] }[];
  /** Name used in the undo history. */
  title: string;
  /** PNG of the source frame, used when no composition is open. */
  framePath: string | null;
  compName: string;
}

function literal(value: unknown): string {
  return JSON.stringify(value).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

const SEND = String.raw`
(function () {
  var P = __PAYLOAD__;
  var TAG = __TAGS__;
  function color(c) { return [c[0] / 255, c[1] / 255, c[2] / 255, 1]; }

  var comp = app.project.activeItem;
  if (!(comp && comp instanceof CompItem)) {
    if (!P.framePath) { alert('Open a composition in After Effects, then send again.', 'APBC Irodori'); return; }
    var file = new File(P.framePath);
    if (!file.exists) { alert('The frame from APBC Irodori could not be found. Send again.', 'APBC Irodori'); return; }
    var item = app.project.importFile(new ImportOptions(file));
    comp = app.project.items.addComp(P.compName, item.width, item.height, 1, 10, 30);
    comp.layers.add(item);
    comp.openInViewer();
  }

  function find(tag) {
    for (var i = 1; i <= comp.numLayers; i++) if (comp.layer(i).comment === tag) return comp.layer(i);
    return null;
  }
  function ensure(tag, name) {
    var layer = find(tag);
    if (!layer) {
      layer = comp.layers.addSolid([1, 1, 1], name, comp.width, comp.height, comp.pixelAspect, comp.duration);
      layer.adjustmentLayer = true;
      layer.comment = tag;
      layer.label = 9;
    }
    var fx = layer.property('ADBE Effect Parade');
    for (var j = fx.numProperties; j >= 1; j--) fx.property(j).remove();
    return layer;
  }

  app.beginUndoGroup('APBC Irodori: ' + P.title);
  try {
    var s = P.stack;

    var match = ensure(TAG.match, 'Irodori Match');
    var mixer = match.property('ADBE Effect Parade').addProperty('ADBE CHANNEL MIXER');
    for (var k = 0; k < 12; k++) mixer.property(k + 1).setValue(s.match.mixer[k]);
    for (var w = 0; w < P.swatches.length; w++) {
      var swatch = match.property('ADBE Effect Parade').addProperty('ADBE Color Control');
      swatch.name = P.swatches[w].name;
      swatch.property(1).setValue(color(P.swatches[w].rgb));
    }
    match.opacity.setValue(s.match.opacity);
    match.enabled = s.match.enabled;

    var tone = ensure(TAG.tone, 'Irodori Tone');
    var tri = tone.property('ADBE Effect Parade').addProperty('ADBE Tritone');
    tri.property(1).setValue(color(s.tone.highlights));
    tri.property(2).setValue(color(s.tone.midtones));
    tri.property(3).setValue(color(s.tone.shadows));
    tri.property(4).setValue(s.tone.blend);
    tone.opacity.setValue(s.tone.opacity);
    tone.enabled = s.tone.enabled;

    match.moveToBeginning();
    tone.moveToBeginning();
  } catch (e) {
    alert('APBC Irodori could not finish: ' + e.toString(), 'APBC Irodori');
  } finally {
    app.endUndoGroup();
  }
})();
`;

const GRAB = String.raw`
(function () {
  var OUT = __OUT__;
  var TAG = __TAGS__;
  var comp = app.project.activeItem;
  if (!(comp && comp instanceof CompItem)) { alert('Open a composition in After Effects, then get the frame again.', 'APBC Irodori'); return; }
  if (app.project.bitsPerChannel === 32) {
    alert('APBC Irodori reads frames from 8 and 16 bpc projects. Switch the project to 8 bpc in File > Project Settings, then try again.', 'APBC Irodori');
    return;
  }
  var off = [];
  for (var i = 1; i <= comp.numLayers; i++) {
    var l = comp.layer(i);
    if ((l.comment === TAG.match || l.comment === TAG.tone) && l.enabled) { l.enabled = false; off.push(l); }
  }
  comp.saveFrameToPng(comp.time, new File(OUT));
  $.global.__irodoriRestore = function () { for (var j = 0; j < off.length; j++) off[j].enabled = true; };
  app.scheduleTask('$.global.__irodoriRestore()', 4000, false);
})();
`;

export function sendScript(p: SendPayload): string {
  return SEND.replace('__PAYLOAD__', () => literal(p)).replace('__TAGS__', () => literal(LAYER_TAG));
}

export function grabScript(outPath: string): string {
  return GRAB.replace('__OUT__', () => literal(outPath)).replace('__TAGS__', () => literal(LAYER_TAG));
}
