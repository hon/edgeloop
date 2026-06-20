#!/usr/bin/env python3
"""pytdx 数据获取 CLI — 通过 stdout NDJSON 与 Node.js 子进程通信"""

import argparse
import json
import os
import struct
import sys
from collections import OrderedDict
from typing import Any, Dict, List

try:
    from pytdx.hq import TdxHq_API
except ImportError:
    print("错误: 请先安装 pytdx: pip install pytdx", file=sys.stderr)
    sys.exit(2)

# ── SOCKS5 代理支持（可选） ──────────────────────────────────────────
# 通过环境变量 SOCKS_PROXY 配置（如 "127.0.0.1:50890"），用于 Lantern/VPN
# 等工具转发 TCP 连接。注意：pytdx 的 TrafficStatSocket 在 import 时继承
# socket.socket，不能简单地替换 socket.socket 名称，需要替换类引用。
_socks_proxy = os.environ.get("SOCKS_PROXY")
if _socks_proxy:
    try:
        import socks
        import pytdx.base_socket_client as bsc

        host, port_str = _socks_proxy.split(":")
        socks.set_default_proxy(socks.SOCKS5, host, int(port_str))

        class SocksTrafficStatSocket(socks.socksocket):
            """TrafficStatSocket 的 SOCKS5 代理版本。"""

            def __init__(self, family, type_):
                socks.socksocket.__init__(self, family=family, type=type_)
                # 流量统计属性（与原始 TrafficStatSocket 兼容）
                self.send_pkg_num = 0
                self.recv_pkg_num = 0
                self.send_pkg_bytes = 0
                self.recv_pkg_bytes = 0
                self.first_pkg_send_time = None
                self.last_api_send_bytes = 0
                self.last_api_recv_bytes = 0

        bsc.TrafficStatSocket = SocksTrafficStatSocket
    except ImportError:
        print("警告: SOCKS_PROXY 已设置但未安装 PySocks (pip install PySocks)", file=sys.stderr)
    except Exception as e:
        print(f"警告: SOCKS_PROXY 配置错误 ({_socks_proxy}): {e}", file=sys.stderr)


# ── 修复 get_security_list 的 GBK 解码问题 ─────────────────────────────
# pytdx 解析证券名称时使用 gbk.decode()，某些证券的字节可能包含非法序列。
# 使用 errors='replace' 避免整体解析失败。
from pytdx.parser.get_security_list import GetSecurityList as _OrigGetSecurityList

_orig_parse_response = _OrigGetSecurityList.parseResponse


def _patched_parse_response(self, body_buf):
    """替代 parseResponse，使用 errors='replace' 处理 GBK 解码错误。"""
    pos = 0
    (num,) = struct.unpack("<H", body_buf[:2])
    pos += 2
    stocks = []
    for i in range(num):
        try:
            one_bytes = body_buf[pos: pos + 29]
            (
                code,
                volunit,
                name_bytes,
                reversed_bytes1,
                decimal_point,
                pre_close_raw,
                reversed_bytes2,
            ) = struct.unpack("<6sH8s4sBI4s", one_bytes)
            code = code.decode("utf-8")
            name = name_bytes.decode("gbk", errors="replace").rstrip("\x00")
            pos += 29
            stocks.append(
                OrderedDict(
                    [
                        ("code", code),
                        ("volunit", volunit),
                        ("decimal_point", decimal_point),
                        ("name", name),
                        ("pre_close", pre_close_raw),
                    ]
                )
            )
        except Exception:
            # 跳过无法解析的条目（极少发生）
            pos += 29
            continue
    return stocks


_OrigGetSecurityList.parseResponse = _patched_parse_response


# ── 通达信行情主站列表 ─────────────────────────────────────────────────
# 按优先顺序排列。
# 注意：pytdx 默认提供的部分主站 IP 已失效（连接超时）。
# 180.153.18.170 经验证在当前网络下可直接访问，设为首选。
# 其余保留作备选（可能在某些网络环境下可达，或需通过 SOCKS5 代理）。
TDX_HOSTS: List[tuple] = [
    ("180.153.18.170", 7709),   # 已验证可用（直连）
    ("119.147.212.81", 7709),   # 原 pytdx 列表 - 深圳电信
    ("120.76.76.102", 7709),    # 原 pytdx 列表 - 阿里云深圳
    ("124.71.192.249", 7709),   # 原 pytdx 列表 - 上海
    ("47.103.40.46", 7709),     # 原 pytdx 列表 - 备用
]

DEFAULT_TIMEOUT = 15  # 秒

# get_security_list 每次最多返回 1000 条记录
SECURITY_LIST_PAGE_SIZE = 1000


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


# pytdx get_security_bars 单次请求最大记录数
# 实测超过此值时服务器返回空（不同主站可能有差异）
MAX_BARS_PER_PAGE = 800


def fetch_kline(args: argparse.Namespace) -> None:
    """获取 K 线数据并以 NDJSON 格式输出（自动分页）。"""
    # pytdx get_security_bars 的 category 参数映射：
    # 0=5分, 1=15分, 2=30分, 3=60分, 4=日, 5=周, 6=月, 7=1分
    period_map: Dict[str, int] = {
        "1m": 7, "5m": 0, "15m": 1, "30m": 2,
        "60m": 3, "1h": 3,
        "1D": 4, "1d": 4, "day": 4,
        "1W": 5, "1w": 5, "week": 5,
        "1M": 6, "month": 6,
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
        category = period
        total_needed = args.count or 5000
        start = 0
        emitted = 0

        while emitted < total_needed:
            page_size = min(MAX_BARS_PER_PAGE, total_needed - emitted)
            data = api.get_security_bars(category, market, args.code, start, page_size)
            if not data:
                break  # 无更多数据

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
                emitted += 1

            start += len(data)

            # 如果返回的记录数少于请求数，说明已取完
            if len(data) < page_size:
                break

        if emitted == 0:
            sys.exit(0)  # 无数据 = 正常退出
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
    """获取指定交易所的证券列表并以 NDJSON 格式输出（支持自动分页）。"""
    api = None
    try:
        api = connect_tdx()
        market = 1 if args.exchange.upper() == "SH" else 0
        start = 0
        total = 0

        while True:
            page = api.get_security_list(market, start)
            if not page:
                break
            for row in page:
                record = {
                    "code": str(row.get("code", "")).strip(),
                    "name": str(row.get("name", "")).strip(),
                    "exchange": args.exchange.upper(),
                }
                print(json.dumps(record, ensure_ascii=False))
                total += 1
            start += SECURITY_LIST_PAGE_SIZE

        if total == 0:
            sys.exit(0)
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
