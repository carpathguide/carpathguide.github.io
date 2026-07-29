const navToggle = document.querySelector(".nav-toggle");
const mainNav = document.querySelector(".main-nav");

if (navToggle && mainNav) {
  navToggle.addEventListener("click", () => {
    const isOpen = mainNav.classList.toggle("is-open");
    navToggle.setAttribute("aria-expanded", String(isOpen));
  });
}

const numberFormatter = new Intl.NumberFormat("ar-SA", {
  maximumFractionDigits: 2,
});
const currencyFormatter = new Intl.NumberFormat("ar-SA", {
  style: "currency",
  currency: "SAR",
  maximumFractionDigits: 2,
});

function readNonNegative(form, name) {
  const field = form.elements.namedItem(name);
  const value = Number(field?.value);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

const fuelCalculator = document.querySelector("[data-fuel-calculator]");

if (fuelCalculator) {
  const form = fuelCalculator.querySelector("form");
  const result = fuelCalculator.querySelector(".calculator-result");

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const distance = readNonNegative(form, "distance");
    const liters = readNonNegative(form, "liters");
    const fuelPrice = readNonNegative(form, "fuel-price");
    const monthlyDistance = readNonNegative(form, "monthly-distance");

    if (!distance || !liters || fuelPrice === null || monthlyDistance === null) {
      result.textContent = "أدخل مسافة ولترات أكبر من صفر، وتأكد من بقية الأرقام.";
      result.classList.add("is-error");
      return;
    }

    const kilometersPerLiter = distance / liters;
    const litersPerHundred = (liters / distance) * 100;
    const costPerKilometer = (liters * fuelPrice) / distance;
    const monthlyCost = costPerKilometer * monthlyDistance;

    result.classList.remove("is-error");
    result.innerHTML = `
      <strong>${numberFormatter.format(kilometersPerLiter)} كم/لتر</strong>
      <span>${numberFormatter.format(litersPerHundred)} لتر لكل 100 كم</span>
      <span>${currencyFormatter.format(costPerKilometer)} لكل كيلومتر</span>
      <span>${currencyFormatter.format(monthlyCost)} تكلفة شهرية تقديرية</span>
    `;
  });
}

const carBudgetCalculator = document.querySelector("[data-car-budget-calculator]");

if (carBudgetCalculator) {
  const form = carBudgetCalculator.querySelector("form");
  const result = carBudgetCalculator.querySelector(".calculator-result");

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const values = ["car-price", "fees", "insurance", "initial-work"].map((name) =>
      readNonNegative(form, name)
    );

    if (values.some((value) => value === null)) {
      result.textContent = "استخدم أرقامًا صحيحة موجبة أو صفرًا في جميع الحقول.";
      result.classList.add("is-error");
      return;
    }

    const [carPrice, fees, insurance, initialWork] = values;
    const extraCosts = fees + insurance + initialWork;
    const total = carPrice + extraCosts;
    const extraShare = total ? (extraCosts / total) * 100 : 0;

    result.classList.remove("is-error");
    result.innerHTML = `
      <strong>${currencyFormatter.format(total)} التكلفة الأولية الكاملة</strong>
      <span>${currencyFormatter.format(extraCosts)} مصاريف فوق سعر الإعلان</span>
      <span>${numberFormatter.format(extraShare)}٪ من الإجمالي مصاريف إضافية</span>
    `;
  });
}
