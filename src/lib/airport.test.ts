import { test } from "node:test";
import assert from "node:assert/strict";
import { getIataCode, extractAirportCode } from "./airport";
import handbooks from "../data/expertHandbooksData.json";

test("getIataCode: no silent TPE fallback for unknown places", () => {
  assert.equal(getIataCode("法國巴黎浪漫文藝7日遊 全攻略"), "CDG");
  assert.equal(getIataCode("火星基地探險"), "");
  assert.equal(getIataCode(""), "");
});

test("getIataCode: single characters inside other words do not match", () => {
  // 尼 (Nepal) used to match inside 威尼斯 (Venice).
  assert.equal(getIataCode("義大利羅馬威尼斯10日遊 全攻略"), "FCO");
  // "ch" used to match any English word containing it.
  assert.equal(getIataCode("Chiang Mai slow travel"), "CNX");
  assert.equal(getIataCode("French cheese tour"), "");
});

test("getIataCode: city wins over its country", () => {
  assert.equal(getIataCode("日本京都大阪5日遊 全攻略"), "KIX");
  assert.equal(getIataCode("日本北海道秘境6日遊 全攻略"), "CTS");
  assert.equal(getIataCode("韓國釜山自由行5日遊 全攻略"), "PUS");
  assert.equal(getIataCode("日本"), "NRT");
});

test("getIataCode: English names", () => {
  assert.equal(getIataCode("Tokyo"), "NRT");
  assert.equal(getIataCode("New York City"), "JFK");
  assert.equal(getIataCode("Los Angeles & Disneyland"), "LAX");
});

test("getIataCode: every expert handbook resolves to the airport of its first city", () => {
  const expected: Record<string, string> = {
    東京: "NRT", 巴黎: "CDG", 羅馬: "FCO", 倫敦: "LHR", 大阪: "KIX", 曼谷: "BKK",
    首爾: "ICN", 琉森: "ZRH", 紐約: "JFK", 雪梨: "SYD", 札幌: "CTS", 新加坡: "SIN",
    清邁: "CNX", 洛杉磯: "LAX", 峇里島: "DPS", 釜山: "PUS", 布拉格: "PRG",
    巴塞隆納: "BCN", 雷克雅維克: "KEF", 皇后鎮: "ZQN",
  };
  for (const handbook of handbooks as Array<{ title: string; cities: Array<{ name: string }> }>) {
    const city = handbook.cities[0].name;
    assert.equal(getIataCode(handbook.title), expected[city], handbook.title);
    assert.equal(getIataCode(city), expected[city], city);
  }
});

test("extractAirportCode keeps its behaviour", () => {
  assert.equal(extractAirportCode("台北 TPE"), "TPE");
  assert.equal(extractAirportCode(""), "");
});
