"use strict";

const filters = document.getElementById("filters");
const search = document.getElementById("search");
const category = document.getElementById("category");
const cards = Array.from(document.querySelectorAll("#catalog > li"));
const count = document.getElementById("result-count");
const empty = document.getElementById("empty-result");

function filterCards() {
  const terms = search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  let visible = 0;
  for (const card of cards) {
    const content = card.textContent.toLocaleLowerCase();
    const matches = (category.value === "all" || category.value === card.dataset.category)
      && terms.every(term => content.includes(term));
    card.hidden = !matches;
    if (matches) visible += 1;
  }
  count.textContent = "共 " + visible + " 篇文档";
  empty.hidden = visible !== 0;
}

search.addEventListener("input", filterCards);
category.addEventListener("change", filterCards);
filters.hidden = false;
filterCards();
