#!/usr/bin/env python3
"""pytdx 数据获取 CLI — 通过 stdout NDJSON 与 Node.js 子进程通信"""

import argparse
import json
import sys
from typing import Any, Dict, List

try:
    from pytdx.hq import TdxHq_API
except ImportError:
    print("错误: 请先安装 pytdx: pip install pytdx", file=sys.stderr)
    sys.exit(2)

# 通达信行情主站 IP 列表（优先连接第一个，失败则轮换）
TDX_HOSTS: List[tuple] = [
    ("119.147.212.81", 7709),   # 深圳电信
    ("120.76.76.102", 7709),    # 阿里云深圳
    ("124.71.192.249", 7709),   # 上海
    ("47.103.40.46", 7709),     # 备用
]

DEFAULT_TIMEOUT = 30  # 秒


def connect_tdx() -> TdxHq_API:
    """连接通达信行情服务器，逐个 IP 尝试直到成功。"""
    api = TdxHq_API()
    for host, port in TDX_HOSTS:
        try:
            if api.connect(host, port, time_out=DEFAULT_TIMEOUT):
                return api
        except Exception:
            continue
    raise ConnectionError("无法连接到任何通达信行情服务器")


def fetch_kline(args: argparse.Namespace) -> None:
    """获取 K 线数据并以 NDJSON 格式输出。"""
    period_map: Dict[str, int] = {
        "1m": 0, "5m": 1, "15m": 2, "30m": 3,
        "60m": 4, "1h": 4,
        "1d": 5, "day": 5,
        "1w": 6, "week": 6,
        "1M": 7, "month": 7,
    }
    period = period_map.get(args.period)
    if period is None:
        print(f"不支持的周期: {args.period}", file=sys.stderr)
        sys.exit(1)

    api = None
    try:
        api = connect_tdx()
        # 1=上交所, 0=深交所
        market = 1 if args.code.startswith("6") else 0
        # pytdx get_security_bars: category=period+4, start=0 表示从最早开始
        data = api.get_security_bars(period + 4, market, args.code, 0, args.count or 800)

        if not data:
            sys.exit(0)  # 无数据 = 正常退出

        for row in data:
            record: Dict[str, Any] = {
                "code": str(row.get("code", args.code)),
                "open": float(row["open"]),
                "high": float(row["high"]),
                "low": float(row["low"]),
                "close": float(row["close"]),
                "vol": int(row["vol"]),
                "amount": float(row["amount"]),
                "datetime": str(row["datetime"]) if row.get("datetime") else "",
            }
            print(json.dumps(record))
    except ConnectionError as e:
        print(f"连接失败: {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"获取 K 线失败: {e}", file=sys.stderr)
        sys.exit(1)
    finally:
        if api:
            api.disconnect()


def fetch_securities(args: argparse.Namespace) -> None:
    """获取指定交易所的证券列表并以 NDJSON 格式输出。"""
    api = None
    try:
        api = connect_tdx()
        market = 1 if args.exchange.upper() == "SH" else 0
        data = api.get_security_list(market, 0)

        if not data:
            sys.exit(0)

        for row in data:
            record = {
                "code": str(row.get("code", "")).strip(),
                "name": str(row.get("name", "")).strip(),
                "exchange": args.exchange.upper(),
            }
            print(json.dumps(record, ensure_ascii=False))
    except ConnectionError as e:
        print(f"连接失败: {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"获取证券列表失败: {e}", file=sys.stderr)
        sys.exit(1)
    finally:
        if api:
            api.disconnect()


def main() -> None:
    parser = argparse.ArgumentParser(description="pytdx 数据获取 CLI")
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
