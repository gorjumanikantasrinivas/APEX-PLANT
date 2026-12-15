"""Unit tests for Phase 2 Risk Engine: impact calculation, compound risk, and backtest metrics."""

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.risk_engine import compute_compound_risk, compute_financial_impact, train_and_evaluate


class TestRiskEngine(unittest.TestCase):
    def test_financial_impact_calculation(self) -> None:
        impact = compute_financial_impact(
            units_at_risk=200,
            margin_per_unit_inr=900,
            overtime_hours=4,
            scrap_units=20,
            endangered_orders=[{"order_id": "ORD-8803", "late_penalty_per_day_inr": 85000, "days_late": 1.0}],
        )
        # 200*900 = 180000; OT 4*4500 = 18000; scrap 20*340 = 6800; penalty = 85000 => 289800
        self.assertEqual(impact["lost_production_inr"], 180000.0)
        self.assertEqual(impact["overtime_inr"], 18000.0)
        self.assertEqual(impact["scrap_inr"], 6800.0)
        self.assertEqual(impact["late_penalty_inr"], 85000.0)
        self.assertEqual(impact["total_inr"], 289800.0)

    def test_compound_risk_uplift(self) -> None:
        single = compute_compound_risk([0.55, 0.10, 0.05], alpha=0.24, min_factors=2)
        self.assertEqual(single["active_factors"], 1)
        self.assertEqual(single["uplift"], 0.0)

        multi = compute_compound_risk([0.65, 0.58, 0.50], alpha=0.24, min_factors=2)
        self.assertEqual(multi["active_factors"], 3)
        self.assertGreater(multi["uplift"], 0.0)
        self.assertGreater(multi["compound_prob"], multi["base_prob"])
        self.assertLessEqual(multi["compound_prob"], 0.99)

    def test_backtest_metrics_value(self) -> None:
        metrics = train_and_evaluate(force=False)
        self.assertGreaterEqual(metrics["events_evaluated"], 8)
        self.assertGreater(metrics["ai_mean_lead_time_hours"], metrics["static_mean_lead_time_hours"])
        self.assertGreaterEqual(metrics["ai_caught_pct"], 80.0)
        self.assertGreater(metrics["inr_avoided"], 500000)
        self.assertGreater(metrics["downtime_hours_avoided"], 10.0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
