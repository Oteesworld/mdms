<?php

namespace App\Support\ChirpStack;

/** Just enough protobuf to talk to ChirpStack's gRPC-web API (the same approach as the live MDMS API). */
final class Proto
{
    public static function varint(int $n): string
    {
        $out = '';
        $v = $n < 0 ? $n + 2 ** 64 : $n;
        do {
            $b = $v & 0x7F;
            $v = intdiv($v, 128);
            $out .= chr($v ? $b | 0x80 : $b);
        } while ($v);

        return $out;
    }

    private static function tag(int $f, int $wt): string
    {
        return self::varint(($f << 3) | $wt);
    }

    public static function uint(int $f, int $n): string
    {
        return $n ? self::tag($f, 0).self::varint($n) : '';
    }

    public static function bool(int $f, bool $b): string
    {
        return $b ? self::tag($f, 0)."\x01" : '';
    }

    public static function bytes(int $f, string $b): string
    {
        return self::tag($f, 2).self::varint(strlen($b)).$b;
    }

    public static function str(int $f, ?string $s): string
    {
        return ($s ?? '') === '' ? '' : self::bytes($f, $s);
    }

    public static function double(int $f, ?float $d): string
    {
        return $d === null ? '' : self::tag($f, 1).pack('e', $d);
    }

    /** map<string,string> field: one entry message per pair. */
    public static function map(int $f, array $kv): string
    {
        $out = '';
        foreach ($kv as $k => $v) {
            $out .= self::bytes($f, self::str(1, (string) $k).self::str(2, (string) $v));
        }

        return $out;
    }

    /** @return array<int, list<array{0:int,1:int|string}>> field => [[wire type, value], ...] */
    public static function decode(string $buf): array
    {
        $out = [];
        $i = 0;
        $n = strlen($buf);
        $rv = function () use ($buf, &$i, $n) {
            $r = 0;
            $s = 0;
            do {
                if ($i >= $n) {
                    throw new \RuntimeException('Truncated protobuf message');
                }
                $b = ord($buf[$i++]);
                $r |= ($b & 0x7F) << $s;
                $s += 7;
            } while ($b & 0x80);

            return $r;
        };
        while ($i < $n) {
            $k = $rv();
            $f = $k >> 3;
            $wt = $k & 7;
            if ($wt === 0) {
                $val = $rv();
            } elseif ($wt === 1) {
                $val = substr($buf, $i, 8);
                $i += 8;
            } elseif ($wt === 2) {
                $len = $rv();
                $val = substr($buf, $i, $len);
                $i += $len;
            } elseif ($wt === 5) {
                $val = substr($buf, $i, 4);
                $i += 4;
            } else {
                throw new \RuntimeException('Unsupported protobuf wire type '.$wt);
            }
            $out[$f][] = [$wt, $val];
        }

        return $out;
    }

    public static function getStr(array $m, int $f): string
    {
        return isset($m[$f][0]) ? (string) $m[$f][0][1] : '';
    }

    public static function getInt(array $m, int $f): int
    {
        return isset($m[$f][0]) ? (int) $m[$f][0][1] : 0;
    }

    public static function getDouble(array $m, int $f): ?float
    {
        return isset($m[$f][0]) ? unpack('e', $m[$f][0][1])[1] : null;
    }

    /** @return list<array> the decoded sub-messages of a repeated message field */
    public static function getAll(array $m, int $f): array
    {
        return array_map(fn ($x) => self::decode($x[1]), $m[$f] ?? []);
    }
}
