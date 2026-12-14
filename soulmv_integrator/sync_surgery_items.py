"""Sync surgery items independently of the active inpatient census."""

import argparse
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sanatio_soulmv_integrator import connect, load_config, post_payload


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="config.prod.json")
    parser.add_argument("--days", type=int, default=7, choices=range(1, 731), metavar="1..730")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    config = load_config(args.config)
    zone = ZoneInfo("America/Sao_Paulo")
    start = (datetime.now(zone) - timedelta(days=args.days)).replace(tzinfo=None)
    url = config["sanatio"]["ingest_url"].rstrip("/").removesuffix("/snapshots") + "/surgery-items"
    with connect("oracle", config["database"]["dsn"]) as conn, conn.cursor() as cursor:
        cursor.execute("""
            SELECT cd_cirurgia_aviso, cd_cirurgia, cd_paciente, cd_atendimento,
                   ds_procedimento, dt_inicio_cirurgia, sn_principal, ds_unidade,
                   potencial_contaminacao
              FROM SANATIO.VW_CIRURGIAS
             WHERE dt_inicio_cirurgia >= :start_at
             ORDER BY dt_inicio_cirurgia, cd_cirurgia_aviso
        """, start_at=start)
        count = 0
        while rows := cursor.fetchmany(250):
            items = [
                dict(source_id=str(key), notice=str(notice), patient=str(patient),
                     attendance=str(attendance) if attendance is not None else None,
                     procedure=procedure, started_at=(started if started.tzinfo else started.replace(tzinfo=zone)).isoformat(),
                     principal=principal == "S", unit=unit, contamination=contamination)
                for key, notice, patient, attendance, procedure, started, principal, unit, contamination in rows
            ]
            count += len(items)
            if not args.check:
                post_payload(url, config["sanatio"]["token"], items)
        print(f"Cirurgias: {count} itens {'lidos' if args.check else 'sincronizados'}")


if __name__ == "__main__":
    main()
