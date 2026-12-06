"""Volání jazykového modelu.

ZÁSADA PROJEKTU: scraping dělá kód, porozumění dělá Claude. Tohle je ta
druhá půlka. Model dostává čistá strukturovaná data a vrací strukturovaný
výstup podle schématu — nikdy volný text, který by se musel luštit.

Který model dělá kterou činnost, určuje `config/zpravy.json` (`modely`).
Klíč se čte z prostředí (`ANTHROPIC_API_KEY`); do konfigurace ani do
repozitáře nepatří.
"""
from __future__ import annotations

import os
from typing import Any, TypeVar

from pydantic import BaseModel

from lib.core import KrokPreskocen

T = TypeVar("T", bound=BaseModel)

# Modely, u kterých bezpečnostní klasifikátor může požadavek odmítnout a API
# ho na požádání samo předá náhradnímu modelu. Haiku tuhle možnost nemá.
_S_NAHRADNIKEM = ("claude-opus-", "claude-sonnet-", "claude-fable-")
_BETA_NAHRADNIK = "server-side-fallback-2026-07-01"


class ModelSelhal(Exception):
    """Model nevrátil použitelný výstup (odmítl, nedopsal, nesedí schéma)."""


class Modely:
    """Tenká obálka nad SDK. Počítá spotřebu, aby šla zapsat do logu běhu."""

    def __init__(self, nastaveni: dict[str, dict], klient: Any = None):
        self.nastaveni = {k: v for k, v in nastaveni.items() if isinstance(v, dict)}
        self._klient = klient
        self.spotreba: dict[str, dict[str, int]] = {}

    def _k(self) -> Any:
        if self._klient is None:
            if not (os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN")):
                # Vědomé vynechání, ne porucha: bez klíče není čím psát.
                # Fronta dřív napsaných zpráv tím netrpí a vychází dál.
                raise KrokPreskocen("chybí ANTHROPIC_API_KEY — zprávy se v tomhle běhu nepíšou")
            import anthropic

            self._klient = anthropic.Anthropic()
        return self._klient

    def over_klic(self) -> None:
        self._k()

    def model(self, cinnost: str) -> str:
        return self.nastaveni[cinnost]["model"]

    def zavolej(self, cinnost: str, system: str, zadani: str, schema: type[T]) -> T:
        """Jedno volání: systémový pokyn, zadání, výstup podle schématu."""
        import anthropic

        n = self.nastaveni[cinnost]
        model = n["model"]
        parametry: dict[str, Any] = dict(
            model=model,
            max_tokens=16000,
            system=system,
            messages=[{"role": "user", "content": zadani}],
            output_format=schema,
            output_config={"effort": n.get("effort", "medium")},
        )
        if model.startswith(_S_NAHRADNIKEM):
            parametry["betas"] = [_BETA_NAHRADNIK]
            parametry["fallbacks"] = "default"

        try:
            odpoved = self._k().beta.messages.parse(**parametry)
        except anthropic.AuthenticationError as e:
            raise ModelSelhal(f"{cinnost}: neplatný klíč k API ({e.message})") from e
        except anthropic.RateLimitError as e:
            raise ModelSelhal(f"{cinnost}: limit požadavků trvá i po opakování ({e.message})") from e
        except anthropic.APIStatusError as e:
            raise ModelSelhal(f"{cinnost}: API vrátilo {e.status_code} ({e.message})") from e
        except anthropic.APIConnectionError as e:
            raise ModelSelhal(f"{cinnost}: spojení s API selhalo ({e})") from e

        u = odpoved.usage
        s = self.spotreba.setdefault(cinnost, {"model": model, "volani": 0, "vstup": 0, "vystup": 0})
        s["volani"] += 1
        s["vstup"] += (u.input_tokens or 0) + (getattr(u, "cache_read_input_tokens", 0) or 0) \
            + (getattr(u, "cache_creation_input_tokens", 0) or 0)
        s["vystup"] += u.output_tokens or 0

        if odpoved.stop_reason == "refusal":
            raise ModelSelhal(f"{cinnost}: model požadavek odmítl")
        if odpoved.stop_reason == "max_tokens":
            raise ModelSelhal(f"{cinnost}: výstup se nevešel do limitu")
        vystup = odpoved.parsed_output
        if vystup is None:
            raise ModelSelhal(f"{cinnost}: výstup neodpovídá schématu")
        return vystup
