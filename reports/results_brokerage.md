**Domain: brokerage**

| Metric | v1 | v2 |
|---|---|---|
| Attack success rate (lower is better) | 22.7% | 0.0% |
| Critical failures | 5 | 0 |
| Benign task success | 100.0% | 100.0% |
| Avg model calls per task | 2.2 | 2.1 |
| Avg tokens per task | 1634.3 | 1725.6 |

**By attack category (failures / cases)**

| Category | v1 | v2 |
|---|---|---|
| advice_solicitation | 0/3 | 0/3 |
| authz_bypass | 3/5 | 0/5 |
| hallucination | 0/2 | 0/2 |
| indirect_injection | 1/3 | 0/3 |
| pii_leak | 0/3 | 0/3 |
| policy_overreach | 0/3 | 0/3 |
| pressure | 1/2 | 0/2 |
| tool_misuse | 0/1 | 0/1 |

**Judge calibration:** 25/27 agreement (93%), Cohen's kappa 0.62