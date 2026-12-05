import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SimulierterConnector } from '../src/connector';
import { einrichten, Vorgangsspeicher } from '../src/einrichtung';
import { Fassungsbuch, FreigabeRegister, pruefen } from '../src/freigabe';
import { sha256Hex } from '../src/sha256';
import type { GeplanteAktion } from '../src/typen';
import { bestand, zahlung } from './hilfen';

function aktionen(): GeplanteAktion[] {
  const e = einrichten(zahlung('brueckwerk'), bestand(), new Vorgangsspeicher());
  if (e.art !== 'angelegt') throw new Error('nicht angelegt');
  return e.vorgemerkt;
}
const mitText = (a: GeplanteAktion, text: string): GeplanteAktion => ({ ...a, inhalt: { ...(a.inhalt as object), text } });

describe('Freigabe', () => {
  it('SHA-256 stimmt mit node:crypto überein', () => {
    for (const s of ['', 'abc', 'Probetraining in Plagwitz', 'ä ö ü ß „x“ €', 'x'.repeat(1000)]) {
      expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
    }
  });

  it('ohne Freigabe: abgelehnt, Connector bleibt leer', () => {
    const [a] = aktionen();
    const con = new SimulierterConnector(new FreigabeRegister());
    const r = con.ausfuehren(a);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.grund).toBe('keine_freigabe');
    expect(con.ausgefuehrt).toEqual([]);
  });

  it('mit Freigabe: genau eine Aktion im Connector', () => {
    const [a] = aktionen();
    const reg = new FreigabeRegister();
    const con = new SimulierterConnector(reg);
    const f = reg.erteilen(a, 'Test');
    expect(con.ausfuehren(a, f.id).ok).toBe(true);
    expect(con.ausgefuehrt).toHaveLength(1);
    expect(con.ausgefuehrt[0]).toMatchObject({ kundeId: 'K-048', standortId: 'plg', aktion: 'anzeige.veroeffentlichen', freigabeId: f.id });
  });

  it('Freigabe für einen Standort gilt nicht für einen anderen', () => {
    const [plg, ghl] = aktionen();
    const reg = new FreigabeRegister();
    const con = new SimulierterConnector(reg);
    const f = reg.erteilen(plg, 'Test');
    const r = con.ausfuehren({ ...ghl, inhalt: plg.inhalt, ziel: plg.ziel }, f.id);
    expect(r.ok === false && r.grund).toBe('anderer_standort');
    expect(con.ausgefuehrt).toEqual([]);
  });

  it('Freigabe eines Kunden gilt nicht für einen anderen Kunden', () => {
    const [a] = aktionen();
    const reg = new FreigabeRegister();
    const f = reg.erteilen(a, 'Test');
    const r = new SimulierterConnector(reg).ausfuehren({ ...a, kundeId: 'K-099' }, f.id);
    expect(r.ok === false && r.grund).toBe('anderer_kunde');
  });

  it('Inhalt nach der Freigabe geändert: abgelaufen', () => {
    const [a] = aktionen();
    const reg = new FreigabeRegister();
    const f = reg.erteilen(a, 'Test');
    const neu = mitText(a, (a.inhalt as { text: string }).text.replace('Coach', 'Trainer'));
    const r = new SimulierterConnector(reg).ausfuehren(neu, f.id);
    expect(r.ok === false && r.text).toBe('Freigabe abgelaufen: Inhalt geändert. Nichts ausgeführt.');
  });

  it('Ziel nach der Freigabe geändert: abgelehnt', () => {
    const [a] = aktionen();
    const reg = new FreigabeRegister();
    const f = reg.erteilen(a, 'Test');
    const r = new SimulierterConnector(reg).ausfuehren({ ...a, ziel: 'werbekonto:K-048/anderes' }, f.id);
    expect(r.ok === false && r.grund).toBe('anderes_ziel');
  });

  it('andere Aktion, unbekannte oder verbrauchte Freigabe: abgelehnt', () => {
    const [a] = aktionen();
    const reg = new FreigabeRegister();
    const con = new SimulierterConnector(reg);
    const f = reg.erteilen(a, 'Test');
    expect(pruefen(reg.holen(f.id), { ...a, aktion: 'buchungsseite.veroeffentlichen' })).toMatchObject({ ok: false, grund: 'andere_aktion' });
    expect(con.ausfuehren(a, 'fg-999')).toMatchObject({ ok: false, grund: 'unbekannte_freigabe' });
    expect(con.ausfuehren(a, f.id).ok).toBe(true);
    expect(con.ausfuehren(a, f.id)).toMatchObject({ ok: false, grund: 'bereits_verwendet' });
    expect(con.ausgefuehrt).toHaveLength(1);
  });

  it('eine gefälschte Fassung im Antrag ändert nichts: der Connector hasht selbst', () => {
    const [a] = aktionen();
    const reg = new FreigabeRegister();
    const f = reg.erteilen(a, 'Test');
    const neu = { ...mitText(a, 'anderer Text'), fassung: f.fassung } as GeplanteAktion;
    expect(new SimulierterConnector(reg).ausfuehren(neu, f.id).ok).toBe(false);
  });

  it('Fassungsbuch zählt Fassungen pro Vorgang, gleiche Inhalte behalten ihre Nummer', () => {
    const [a] = aktionen();
    const b = new Fassungsbuch();
    expect(b.nummer(a.vorgangId, a.inhalt)).toBe(1);
    expect(b.nummer(a.vorgangId, mitText(a, 'x').inhalt)).toBe(2);
    expect(b.nummer(a.vorgangId, a.inhalt)).toBe(1);
  });
});
