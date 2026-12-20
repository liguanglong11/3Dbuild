#!/usr/bin/env python3
"""Independent MBP-Canon 0.1 reference (not using the Node implementation).

Usage: python3 mbp_canon.py <vectors.json>
vectors.json: {"vectors":[<json value>, ...]}
stdout: JSON array [{canonical, sha256}, ...]
"""
import sys, json, hashlib, math
from decimal import Decimal

def assert_well_formed(s: str) -> str:
    # Python strings can contain lone surrogates from JSON \uD800 escapes.
    for ch in s:
        if 0xD800 <= ord(ch) <= 0xDFFF:
            raise ValueError('lone surrogate in string')
    return s

def escape_string(s: str) -> str:
    assert_well_formed(s)
    # json.dumps(ensure_ascii=False) matches ECMAScript JSON.stringify on the tested
    # characters (quotes, backslash, control chars, literal non-ASCII incl. emoji).
    return json.dumps(s, ensure_ascii=False)

def number_str(x: float) -> str:
    if isinstance(x, bool):
        raise TypeError('bool is not a number')
    if not math.isfinite(x):
        raise ValueError('non-finite number')
    if x == 0:
        return '0'
    sign = '-' if x < 0 else ''
    ax = abs(x)
    # ECMAScript Number::toString uses decimal notation for 1e-6 <= |x| < 1e21,
    # exponential notation otherwise.
    if 1e-6 <= ax < 1e21:
        # Decimal(repr(...)) preserves the shortest round-trip digits Python printed.
        s = format(Decimal(repr(ax)), 'f')
        if '.' in s:
            s = s.rstrip('0').rstrip('.')
        return sign + s
    s = repr(ax).lower()
    if 'e' in s:
        mant, exp = s.split('e')
        exp = int(exp)
    else:
        # Convert a fixed repr to exponential (rare for our range)
        d = Decimal(repr(ax)).normalize()
        sign_, digits, exp = d.as_tuple()
        mant = ''.join(str(d) for d in digits)
        mant = (mant[0] + ('.' + mant[1:] if len(mant) > 1 else ''))
        exp = exp + len(digits) - 1
    if '.' in mant:
        mant = mant.rstrip('0').rstrip('.')
    return sign + mant + 'e' + ('+' if exp >= 0 else '-') + str(abs(exp))

def canonical(v) -> str:
    if v is None:
        return 'null'
    if v is True:
        return 'true'
    if v is False:
        return 'false'
    if isinstance(v, str):
        return escape_string(v)
    if isinstance(v, (int, float)):
        return number_str(float(v))
    if isinstance(v, list):
        return '[' + ','.join(canonical(x) for x in v) + ']'
    if isinstance(v, dict):
        # Python sorts strings by Unicode code point by default; this is the MBP-Canon rule.
        # (RFC 8785/JCS sorts by UTF-16 code units instead — not our rule.)
        keys = sorted(k for k in v.keys() if v[k] is not None or True)
        # JSON.parse cannot create undefined values; all keys are present.
        for k in keys:
            assert_well_formed(k)
        return '{' + ','.join(escape_string(k) + ':' + canonical(v[k]) for k in keys) + '}'
    raise TypeError('unsupported JSON value type: ' + type(v).__name__)

def main():
    path = sys.argv[1]
    with open(path, 'r', encoding='utf-8') as f:
        data = json.load(f, parse_int=float, parse_float=float)
    out = []
    for v in data['vectors']:
        c = canonical(v)
        out.append({'canonical': c, 'sha256': hashlib.sha256(c.encode('utf-8')).hexdigest()})
    json.dump(out, sys.stdout, ensure_ascii=False)

if __name__ == '__main__':
    main()
