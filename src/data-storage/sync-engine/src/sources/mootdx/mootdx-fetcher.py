#!/usr/bin/env python3
"""mootdx 数据获取 CLI — 通过 stdout NDJSON 与 Node.js 子进程通信

mootdx 是 pytdx 的现代化继任者，内置多服务器自动发现、正确处理 GBK 编码。
相比 pytdx-fetcher.py，本脚本移除了 90+ 行 hack 代码（SOCKS5 monkey-patch、
GBK 解码 patch、硬编码服务器 IP 列表、手动重连函数）。
"""

import argparse
import json
import sys
from typing import Any, Dict

try:
    from mootdx.quotes import Quotes
except ImportError:
    print("错误: 请先安装 mootdx: pip install 'mootdx[all]'", file=sys.stderr)
    sys.exit(2)

# ── 周期映射 ──────────────────────────────────────────────────────────
# mootdx frequency 使用数字码，分钟/小时码与 pytdx 相同 (0-3, 7)，
# 但日/周/月码不同 (9/10/11 vs pytdx 的 4/5/6)。
PERIOD_MAP: Dict[str, int] = {
    "1m": 7,
    "5m": 0,
    "15m": 1,
    "30m": 2,
    "60m": 3,
    "1h": 3,
    "1d": 9,
    "1D": 9,
    "1w": 10,
    "1W": 10,
    "1M": 11,
}


def fetch_kline(args: argparse.Namespace) -> None:
    """获取 K 线数据并以 NDJSON 格式输出。"""
    period = PERIOD_MAP.get(args.period)
    if period is None:
        print(f"不支持的周期: {args.period}", file=sys.stderr)
        sys.exit(1)

    try:
        client = Quotes.factory(market="std")
        count = args.count or 800

        data = client.bars(
            symbol=args.code,
            frequency=period,
            start=0,
            offset=count,
        )

        # mootdx bars() 返回 DataFrame，用 .empty 检查
        if data is None or (hasattr(data, 'empty') and data.empty):
            sys.exit(0)

        records = data.to_dict('records')
        for row in records:
            record: Dict[str, Any] = {
                "code": str(row.get("code", args.code)).replace("\x00", ""),
                "open": float(row.get("open", 0)),
                "high": float(row.get("high", 0)),
                "low": float(row.get("low", 0)),
                "close": float(row.get("close", 0)),
                "vol": int(row.get("vol", row.get("volume", 0))),
                "amount": float(row.get("amount", 0)),
                "datetime": str(row.get("datetime", row.get("date", ""))).replace("\x00", ""),
            }
            print(json.dumps(record))

    except Exception as e:
        print(f"获取 K 线失败: {e}", file=sys.stderr)
        sys.exit(1)


def fetch_securities(args: argparse.Namespace) -> None:
    """获取指定交易所的证券列表并以 NDJSON 格式输出。"""
    try:
        client = Quotes.factory(market="std")
        market = 1 if args.exchange.upper() == "SH" else 0

        page = client.stocks(market=market)

        # mootdx stocks() 返回 DataFrame，用 .empty 检查
        if page is None or (hasattr(page, 'empty') and page.empty):
            sys.exit(0)

        records = page.to_dict('records')
        for row in records:
            record = {
                "code": str(row.get("code", "")).strip().replace("\x00", ""),
                "name": str(row.get("name", "")).strip().replace("\x00", ""),
                "exchange": args.exchange.upper(),
            }
            print(json.dumps(record, ensure_ascii=False))

    except Exception as e:
        print(f"获取证券列表失败: {e}", file=sys.stderr)
        sys.exit(1)


def main() -> None:
    parser = argparse.ArgumentParser(description="mootdx 数据获取 CLI")
    subparsers = parser.add_subparsers(dest="command", required=True)

    # kline 子命令
    kline_parser = subparsers.add_parser("kline", help="获取 K 线数据")
    kline_parser.add_argument("--code", required=True, help="证券代码，如 600519")
    kline_parser.add_argument("--period", required=True, help="K 线周期: 1m/5m/15m/30m/60m/1h/1d/1w/1M")
    kline_parser.add_argument("--count", type=int, default=800, help="获取的 K 线根数（默认 800）")

    # securities 子命令
    sec_parser = subparsers.add_parser("securities", help="获取证券列表")
    sec_parser.add_argument("--exchange", required=True, choices=["SH", "SZ"], help="交易所: SH 或 SZ")

    args = parser.parse_args()

    if args.command == "kline":
        fetch_kline(args)
    elif args.command == "securities":
        fetch_securities(args)


if __name__ == "__main__":
    main()
