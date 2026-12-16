# -*- coding: utf-8 -*-
"""Synchronise the committed translation registries with extracted keys.

- tools/i18n_strings.json : Persian UI fragment -> {en, ru}
- tools/i18n_data.json    : English net/pin descriptions -> {fa, ru}

Existing translations are never overwritten; new keys are added with empty
target slots so `node tools/translate_i18n.js ...` can fill them.
"""
import csv, io, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import extract_i18n


def load(path, default):
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    return default


def data_keys():
    keys = set()
    nets = os.path.join(ROOT, 'netlist', 'nets.csv')
    with open(nets, encoding='utf-8-sig') as f:
        for r in csv.DictReader(f):
            d = (r.get('Description') or '').strip()
            if d and not extract_i18n.has_fa(d):
                keys.add(d)
    nl = os.path.join(ROOT, 'netlist', 'netlist.csv')
    with open(nl, encoding='utf-8-sig') as f:
        for r in csv.DictReader(f):
            d = (r.get('Notes') or '').strip()
            if d and not extract_i18n.has_fa(d):
                keys.add(d)
    tnets = os.path.join(ROOT, 'transistor-clock', 'netlist', 'nets.csv')
    if os.path.exists(tnets):
        with open(tnets, encoding='utf-8-sig') as f:
            for r in csv.DictReader(f):
                d = (r.get('Description') or '').strip()
                if d and not extract_i18n.has_fa(d):
                    keys.add(d)
    return sorted(keys)


def main():
    if hasattr(sys.stdout, 'buffer'):
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    fa_keys = extract_i18n.extract_all(ROOT)
    reg_path = os.path.join(HERE, 'i18n_strings.json')
    reg = load(reg_path, {})
    added = 0
    for k in fa_keys:
        if k not in reg:
            reg[k] = {'en': '', 'ru': ''}
            added += 1
    # drop keys that no longer occur anywhere? keep them as translation memory.
    with open(reg_path, 'w', encoding='utf-8') as f:
        json.dump(reg, f, ensure_ascii=False, indent=1, sort_keys=True)

    data_path = os.path.join(HERE, 'i18n_data.json')
    dreg = load(data_path, {})
    dadded = 0
    for k in data_keys():
        if k not in dreg:
            dreg[k] = {'fa': '', 'ru': ''}
            dadded += 1
    with open(data_path, 'w', encoding='utf-8') as f:
        json.dump(dreg, f, ensure_ascii=False, indent=1, sort_keys=True)
    print('fa keys: %d total, %d new -> %s' % (len(reg), added, reg_path))
    print('data keys: %d total, %d new -> %s' % (len(dreg), dadded, data_path))


if __name__ == '__main__':
    main()
