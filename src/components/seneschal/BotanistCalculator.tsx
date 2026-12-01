import { useMemo, useState, type ReactNode } from "react";
import Select from "react-select";
import {
  BOTANIST_FAMILIES,
  BOTANIST_PLANT_PRODUCE,
  BOTANIST_PLANTS,
  BOTANIST_RECIPES,
  botanistFlowerDye,
  botanistRecipesForPlant,
  computeBotanistCycle,
  computeBotanistProduction,
  findBotanistRecipe,
  type BotanistRecipe,
} from "../../lib/seneschal";
import { formatPoints } from "../../lib/format";
import { menuPortalStyle, selectClassNames } from "../garde-robe/selectTheme";
import { Toggle, Line, Total } from "./controls";
import SelectField from "../ui/Select";

const money = (raw: string): number => {
  const n = Number(String(raw).replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const labelClass =
  "block text-[0.5625rem] font-semibold uppercase tracking-[0.14em] text-parchment-dim";

function formatHours(hours: number): string {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m}`;
}

const range = (min: number, max: number): string =>
  min === max ? formatPoints(min) : `${formatPoints(min)} – ${formatPoints(max)}`;

const DEFAULT_PLANT = "guedes";
const DEFAULT_RECIPE =
  botanistRecipesForPlant(DEFAULT_PLANT)[0]?.id ?? BOTANIST_RECIPES[0].id;

type Mode = "grow" | "buy";

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span aria-hidden="true" className="font-display text-xs tabular-nums text-gold/70">
          {n}
        </span>
        <h3 className="label-caps">{title}</h3>
      </div>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-gold/15 bg-ink/40 px-2.5 py-2">
      <dt className="text-[0.5rem] uppercase leading-snug tracking-[0.12em] text-parchment-dim">{label}</dt>
      <dd className="mt-0.5 font-display text-sm tabular-nums text-parchment">{value}</dd>
    </div>
  );
}

/**
 * Champ numérique à boutons − / +. Les compteurs sont entiers, les prix
 * avancent par 0,05 écu ; la saisie clavier reste libre (un champ vide = inconnu).
 */
function Stepper({
  id, label, value, onChange, step, min = 0, max, suffix, integer = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  step: number;
  min?: number;
  max?: number;
  suffix?: string;
  integer?: boolean;
}) {
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min, n));
  const base = () => {
    if (value.trim() === "") return integer ? min : 0;
    const n = Number(value.replace(",", "."));
    return Number.isFinite(n) ? n : min;
  };

  const setValue = (n: number) => {
    const clamped = clamp(integer ? Math.round(n) : Math.round(n * 100) / 100);
    onChange(String(clamped));
  };

  const nudge = (direction: 1 | -1) => {
    // Un prix vide reste « inconnu » : seul « + » lui donne une valeur de départ.
    if (!integer && value.trim() === "" && direction === -1) return;
    setValue(base() + direction * step);
  };

  const type = (raw: string) => {
    if (!integer) return onChange(raw);
    const digits = raw.replace(/\D+/g, "").replace(/^0+(?=\d)/, "");
    if (digits !== "" && max !== undefined && Number(digits) > max) return onChange(String(max));
    onChange(digits);
  };

  const button =
    "flex w-8 flex-none items-center justify-center border border-gold/20 bg-ink/40 text-sm text-parchment-dim transition-colors hover:border-gold/40 hover:text-gold focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-gold";

  return (
    <div className="min-w-0">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="mt-1.5 flex items-stretch">
        <button
          type="button"
          aria-label={`Diminuer : ${label}`}
          onClick={() => nudge(-1)}
          className={`${button} border-r-0`}
        >
          −
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            id={id}
            type="number"
            inputMode={integer ? "numeric" : "decimal"}
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => type(e.target.value)}
            className={`w-full border-y border-gold/20 bg-ink/60 py-1.5 pl-2.5 text-sm tabular-nums text-parchment transition-colors [appearance:textfield] hover:border-gold/40 focus:border-gold [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${suffix ? "pr-14" : "pr-2.5"}`}
          />
          {suffix ? (
            <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[0.5rem] uppercase tracking-[0.12em] text-parchment-dim/60">
              {suffix}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          aria-label={`Augmenter : ${label}`}
          onClick={() => nudge(1)}
          className={`${button} border-l-0`}
        >
          +
        </button>
      </div>
    </div>
  );
}

export default function BotanistCalculator() {
  const [mode, setMode] = useState<Mode>("grow");
  const [plantKey, setPlantKey] = useState(DEFAULT_PLANT);
  const [recipeId, setRecipeId] = useState(DEFAULT_RECIPE);
  const [potsStr, setPotsStr] = useState("5");
  const [harvestsStr, setHarvestsStr] = useState("5");
  const [batchStr, setBatchStr] = useState("1");
  const [potPriceStr, setPotPriceStr] = useState("10");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [outputPriceStr, setOutputPriceStr] = useState("2");
  const [growth, setGrowth] = useState(0); // 0 | 10 | 20 | 30
  const [intelligenceStr, setIntelligenceStr] = useState("0");
  const [virtue, setVirtue] = useState(0); // 0 | 1.5 | 9.5
  const [skill, setSkill] = useState(0); // 0 | 10 | 20 | 30
  const [colorantBonus, setColorantBonus] = useState(false);

  const plant = BOTANIST_PLANTS.find((entry) => entry.key === plantKey) ?? BOTANIST_PLANTS[0];
  const recipe: BotanistRecipe = findBotanistRecipe(recipeId) ?? BOTANIST_RECIPES[0];
  const produceKey = BOTANIST_PLANT_PRODUCE[plant.key];
  const grow = mode === "grow";

  // Toutes les recettes restent accessibles : seule la culture choisie change le calcul.
  const usesHarvest = (entry: BotanistRecipe) =>
    grow && entry.ingredients.some((ingredient) => ingredient.key === produceKey);

  const consumesHarvest = usesHarvest(recipe);
  const boughtIngredients = consumesHarvest
    ? recipe.ingredients.filter((ingredient) => ingredient.key !== produceKey)
    : recipe.ingredients;
  const produceLabel = recipe.ingredients.find((ingredient) => ingredient.key === produceKey)?.label ?? plant.label;

  const parsedPrices = useMemo(() => {
    const next: Record<string, number> = {};
    for (const [key, value] of Object.entries(prices)) next[key] = money(value);
    return next;
  }, [prices]);

  const growthSkill = plant.kind === "fleur" ? "Floriculteur" : "Pépiniériste";
  const growthTarget = plant.kind === "fleur" ? "la pousse des fleurs" : "la pousse des arbres et buissons";

  const cycle = useMemo(
    () =>
      computeBotanistCycle({
        plantKey: plant.key,
        recipeId: recipe.id,
        pots: money(potsStr) || 1,
        harvestsPerPot: money(harvestsStr) || 1,
        potPrice: money(potPriceStr),
        prices: parsedPrices,
        outputPrice: money(outputPriceStr),
        growthReductionPercent: plant.kind === "epice" ? 0 : growth,
        intelligence: Math.round(money(intelligenceStr)) || 0,
        virtuePercent: virtue,
        skillPercent: skill,
        colorantBonus,
      }),
    [plant.key, plant.kind, recipe.id, potsStr, harvestsStr, potPriceStr, parsedPrices, outputPriceStr, growth, intelligenceStr, virtue, skill, colorantBonus],
  );

  const production = useMemo(
    () =>
      computeBotanistProduction({
        recipeId: recipe.id,
        batch: money(batchStr) || 1,
        prices: parsedPrices,
        outputPrice: money(outputPriceStr),
        intelligence: Math.round(money(intelligenceStr)) || 0,
        virtuePercent: virtue,
        skillPercent: skill,
        colorantBonus,
      }),
    [recipe.id, batchStr, parsedPrices, outputPriceStr, intelligenceStr, virtue, skill, colorantBonus],
  );

  // Un prix saisi à 0 est un vrai prix : seule une case vide signifie « inconnu ».
  const hasPrice = outputPriceStr.trim() !== "";
  const hasMaterialPrice = boughtIngredients.some(
    (ingredient) => (prices[ingredient.key] ?? "").trim() !== "",
  );
  const flowerDye = botanistFlowerDye(recipe);

  const bonuses: string[] = [];
  if (Math.round(money(intelligenceStr)) > 0) bonuses.push(`INT ${Math.round(money(intelligenceStr))}`);
  if (virtue > 0) bonuses.push(`Don de soi ${formatPoints(virtue)} %`);
  if (consumesHarvest && plant.kind !== "epice" && growth > 0) bonuses.push(`${growthSkill} −${growth} %`);
  if (recipe.trim && skill > 0) bonuses.push(`Jardinier −${skill} %`);
  if (colorantBonus && flowerDye) bonuses.push("Broyeur de couleurs");
  const bonusSummary = bonuses.length > 0 ? bonuses.join(" · ") : "aucun bonus";

  const plantOptions = BOTANIST_PLANTS.map((entry) => ({ value: entry.key, label: entry.label }));
  const selectedPlant = plantOptions.find((option) => option.value === plant.key) ?? plantOptions[0];
  const recipeLabel = (entry: BotanistRecipe) =>
    `${entry.name} · ${formatHours(entry.hours)}${usesHarvest(entry) ? " · récolte" : ""}`;
  const recipeValue = { value: recipe.id, label: recipeLabel(recipe) };
  const recipeOptions = BOTANIST_FAMILIES.map((family) => ({
    label: family.label,
    options: BOTANIST_RECIPES.filter((entry) => entry.family === family.id).map((entry) => ({
      value: entry.id,
      label: recipeLabel(entry),
      harvest: usesHarvest(entry),
    })),
  })).filter((group) => group.options.length > 0);

  // Les recettes qui transforment la culture choisie ressortent en doré dans le menu.
  const recipeClassNames = {
    ...selectClassNames,
    option: (st: any) =>
      `cursor-pointer px-2.5 py-1.5 text-sm transition-colors ${st.isFocused ? "bg-gold/15" : ""} ${
        st.data?.harvest || st.isFocused ? "text-gold-light" : "text-parchment"
      }`,
  };

  const reset = () => {
    setMode("grow");
    setPlantKey(DEFAULT_PLANT);
    setRecipeId(DEFAULT_RECIPE);
    setPotsStr("5");
    setHarvestsStr("5");
    setBatchStr("1");
    setPotPriceStr("10");
    setPrices({});
    setOutputPriceStr("2");
    setGrowth(0);
    setIntelligenceStr("0");
    setVirtue(0);
    setSkill(0);
    setColorantBonus(false);
  };

  const modeButton = (id: Mode, title: string, hint: string) => (
    <button
      type="button"
      aria-pressed={mode === id}
      onClick={() => setMode(id)}
      className={`border px-3 py-2 text-left transition-colors ${
        mode === id
          ? "border-gold bg-gold/10 text-parchment"
          : "border-gold/20 bg-ink/40 text-parchment-dim hover:border-gold/40"
      }`}
    >
      <span className="block font-display text-sm tracking-[0.03em]">{title}</span>
      <span className="mt-0.5 block text-[0.625rem] leading-snug text-parchment-dim/70">{hint}</span>
    </button>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
      {/* Inputs */}
      <div className="min-w-0 space-y-5">
        <section className="card-dark texture-noise min-w-0 p-5 sm:p-6" aria-labelledby="bot-flux-titre">
          <h2 id="bot-flux-titre" className="label-caps">Ma production</h2>

          <div role="group" aria-label="Type de simulation" className="mt-3 grid gap-2 sm:grid-cols-2">
            {modeButton("grow", "Je cultive", "Pots, récolte, puis fabrication")}
            {modeButton("buy", "J’achète les matières", "Fabrication seule, sans culture")}
          </div>

          <p className="mt-3 text-[0.6875rem] leading-relaxed text-parchment-dim">
            {grow
              ? "Vos pots poussent, vous récoltez, puis vous transformez. Le calcul part du rendement de la culture."
              : "Vous achetez les matières au marché et fabriquez directement. Ni pot, ni pousse, ni récolte."}
          </p>

          <div className="mt-5 space-y-5 border-t border-gold/15 pt-5">
            {grow ? (
              <Step n={1} title="La culture">
                <div>
                  <label htmlFor="bot-culture" className={labelClass}>Culture</label>
                  <div className="mt-1.5">
                    <Select
                      unstyled
                      inputId="bot-culture"
                      options={plantOptions}
                      value={selectedPlant}
                      onChange={(opt: any) => {
                        const key = opt?.value ?? plant.key;
                        const nextPlant = BOTANIST_PLANTS.find((entry) => entry.key === key) ?? plant;
                        setPlantKey(nextPlant.key);
                        const candidates = botanistRecipesForPlant(nextPlant.key);
                        setRecipeId(
                          candidates.find((entry) => entry.id.startsWith("dose-"))?.id ??
                            candidates[0]?.id ??
                            recipeId,
                        );
                        if (nextPlant.kind === "epice") setGrowth(0);
                      }}
                      isSearchable
                      isClearable={false}
                      menuPlacement="auto"
                      menuPortalTarget={typeof document !== "undefined" ? document.body : undefined}
                      styles={{ menuPortal: menuPortalStyle }}
                      classNames={selectClassNames}
                      placeholder="Choisissez une culture..."
                    />
                  </div>
                </div>

                {consumesHarvest ? (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Stepper id="bot-pots" label="Pots cultivés" value={potsStr} onChange={setPotsStr} step={1} min={1} max={6} suffix="pots" integer />
                      <Stepper id="bot-harvests" label="Cueillettes par pot" value={harvestsStr} onChange={setHarvestsStr} step={1} min={1} max={5} suffix="par pot" integer />
                    </div>

                    <p className="text-[0.625rem] leading-snug text-parchment-dim/60">
                      Rendement : {range(plant.yieldMin, plant.yieldMax)} par pot
                      <span className="mx-1.5 text-gold/40">·</span>
                      pousse {formatHours(plant.hours)}
                      <span className="mx-1.5 text-gold/40">·</span>
                      arrosage toutes les {plant.waterEvery} h
                    </p>
                    <p className="border-l-2 border-gold/40 pl-2 text-[0.625rem] leading-snug text-parchment-dim">
                      6 pots et 5 cueillettes par pot maximum : les compteurs s'arrêtent là.
                    </p>
                  </>
                ) : (
                  <p className="border-l-2 border-gold/40 pl-2 text-[0.625rem] leading-snug text-parchment-dim">
                    Cette recette n’utilise pas votre culture ({plant.label}). Indiquez le nombre de fabrications à l’étape 2 : les matières viennent de votre stock ou du marché.
                  </p>
                )}
              </Step>
            ) : null}

            <Step n={grow ? 2 : 1} title="La production">
              <div>
                <label htmlFor="bot-prod" className={labelClass}>Recette</label>
                <div className="mt-1.5">
                  <Select
                    unstyled
                    inputId="bot-prod"
                    options={recipeOptions as any}
                    value={recipeValue}
                    onChange={(opt: any) => setRecipeId(opt?.value ?? recipe.id)}
                    isSearchable
                    isClearable={false}
                    menuPlacement="auto"
                    menuPortalTarget={typeof document !== "undefined" ? document.body : undefined}
                    styles={{ menuPortal: menuPortalStyle }}
                    classNames={recipeClassNames}
                    placeholder="Choisissez une production..."
                  />
                </div>
              </div>

              {grow ? (
                <p className="border-l-2 border-gold/40 pl-2 text-[0.6875rem] leading-snug text-parchment-dim">
                  Toutes les recettes sont listées. Celles en or, marquées « récolte », transforment votre culture ; les autres utilisent les matières de votre stock ou du marché.
                </p>
              ) : null}

              <div className="rounded border border-gold/15 bg-ink/40 p-3 text-xs leading-relaxed text-parchment-dim">
                <span className="font-display text-sm text-parchment">{recipe.name}</span>
                <span className="mx-2 text-gold/40">·</span>
                <span className="tabular-nums">
                  {(consumesHarvest ? cycle.outputPerBatch : production.outputPerBatch)} unité
                  {(consumesHarvest ? cycle.outputPerBatch : production.outputPerBatch) > 1 ? "s" : ""} / fabrication
                </span>
                <span className="mx-2 text-gold/40">·</span>
                <span className="tabular-nums">{formatHours(recipe.hours)}</span>
                <span className="mx-2 text-gold/40">·</span>
                <span className="tabular-nums">{recipe.xp} XP</span>
                <span className="mx-2 text-gold/40">·</span>
                <span className="tabular-nums">{recipe.energy} PE</span>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  {recipe.ingredients.map((ingredient) => (
                    <span key={ingredient.key} className="tabular-nums">
                      {ingredient.qty} × {ingredient.label}
                      {consumesHarvest && ingredient.key === produceKey ? " (récolté)" : ""}
                    </span>
                  ))}
                </div>
              </div>

              {consumesHarvest ? null : (
                <div>
                  <Stepper id="bot-lots" label="Fabrications" value={batchStr} onChange={setBatchStr} step={1} min={1} max={99} integer />
                  <p className="mt-1 text-[0.625rem] leading-snug text-parchment-dim/60">
                    1 fabrication = 1 clic sur Travailler.
                  </p>
                </div>
              )}
            </Step>

            <Step n={grow ? 3 : 2} title="Les prix">
              {consumesHarvest ? (
                <Stepper id="bot-prix-pot" label="Prix d’un pot de culture" value={potPriceStr} onChange={setPotPriceStr} step={0.05} min={0} suffix="écus" />
              ) : null}

              {boughtIngredients.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {boughtIngredients.map((ingredient) => (
                    <Stepper
                      key={ingredient.key}
                      id={`bot-mat-${ingredient.key}`}
                      label={`${ingredient.qty} × ${ingredient.label}`}
                      value={prices[ingredient.key] ?? ""}
                      onChange={(value) => setPrices((prev) => ({ ...prev, [ingredient.key]: value }))}
                      step={0.05}
                      min={0}
                      suffix="écus"
                    />
                  ))}
                </div>
              ) : (
                <p className="text-[0.625rem] leading-snug text-parchment-dim/60">
                  Aucune matière à acheter : la récolte des pots suffit.
                </p>
              )}

              <Stepper id="bot-prix-vente" label="Prix de vente par unité" value={outputPriceStr} onChange={setOutputPriceStr} step={0.05} min={0} suffix="écus" />
            </Step>
          </div>
        </section>

        <details className="card-dark texture-noise group min-w-0">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5 sm:p-6 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              <span className="label-caps block">Options avancées</span>
              <span className="mt-1 block text-xs leading-snug text-parchment-dim">
                Bonus de temps : {bonusSummary}
              </span>
            </span>
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 flex-none text-gold/60 transition-transform group-open:rotate-180"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>

          <div className="space-y-4 border-t border-gold/15 px-5 py-5 sm:px-6">
            {consumesHarvest && plant.kind !== "epice" ? (
              <div>
                <span className={labelClass}>{growthSkill}</span>
                <div role="group" aria-label={growthSkill} className="mt-1.5 flex gap-2">
                  {[
                    { value: 0, label: "Aucune" },
                    { value: 10, label: "−10 %" },
                    { value: 20, label: "−20 %" },
                    { value: 30, label: "−30 %" },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={growth === option.value}
                      onClick={() => setGrowth(option.value)}
                      className={`flex-1 border py-1.5 text-xs transition-colors ${growth === option.value ? "border-gold bg-gold/15 text-gold" : "border-gold/20 bg-ink/40 text-parchment-dim hover:border-gold/40"}`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[0.625rem] text-parchment-dim/60">Réduit {growthTarget}.</p>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <Stepper id="bot-intelligence" label="Intelligence (0 – 255)" value={intelligenceStr} onChange={setIntelligenceStr} step={1} min={0} max={255} suffix="pts" integer />
              <div>
                <span className={labelClass}>Vertu · Don de soi</span>
                <div role="group" aria-label="Vertu · Don de soi" className="mt-1.5 flex gap-2">
                  {[0, 1.5, 9.5].map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={virtue === option}
                      onClick={() => setVirtue(option)}
                      className={`flex-1 border py-1.5 text-xs transition-colors ${virtue === option ? "border-gold bg-gold/15 text-gold" : "border-gold/20 bg-ink/40 text-parchment-dim hover:border-gold/40"}`}
                    >
                      {option === 0 ? "Aucune" : `${formatPoints(option)} %`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-[0.625rem] text-parchment-dim/60">
              Intelligence : {formatPoints(Math.round(Math.round(money(intelligenceStr)) || 0) / 255 * 20)} % de réduction du temps.
            </p>

            {recipe.trim ? (
              <div>
                <label htmlFor="bot-skill" className={labelClass}>Jardinier</label>
                <div className="mt-1.5">
                  <SelectField
                    inputId="bot-skill"
                    options={[
                      { value: "0", label: "Aucune" },
                      { value: "10", label: "−10 %" },
                      { value: "20", label: "−20 %" },
                      { value: "30", label: "−30 %" },
                    ]}
                    value={String(skill)}
                    onChange={(value) => setSkill(Number(value))}
                    ariaLabel="Jardinier"
                    placeholder="Aucune"
                    size="sm"
                  />
                </div>
                <p className="mt-1 text-[0.625rem] text-parchment-dim/60">La taille des arbres et buissons bénéficie de la réduction.</p>
              </div>
            ) : (
              <p className="text-[0.625rem] text-parchment-dim">Jardinier ne s’applique pas à cette production.</p>
            )}

            {flowerDye ? (
              <div className="border-t border-gold/10 pt-3">
                <Toggle
                  id="bot-broyeur"
                  checked={colorantBonus}
                  onChange={setColorantBonus}
                  label="Broyeur de couleurs"
                  hint="+1 colorant par lot de fleurs"
                />
              </div>
            ) : null}
          </div>
        </details>
      </div>

      {/* Results */}
      <aside className="card-dark texture-noise min-w-0 p-5 sm:p-6 lg:sticky lg:top-28" aria-labelledby="bot-resultat-titre">
        <div className="flex items-center justify-between gap-3">
          <h2 id="bot-resultat-titre" className="label-caps">Résultats</h2>
          <button
            type="button"
            onClick={reset}
            className="border border-gold/25 px-2.5 py-1 text-[0.5625rem] font-semibold uppercase tracking-[0.12em] text-parchment-dim transition-colors hover:border-gold/50 hover:text-parchment"
          >
            Réinitialiser
          </button>
        </div>

        <div aria-live="polite" className="mt-4">
          <p className="text-[0.5625rem] uppercase tracking-[0.18em] text-parchment-dim">
            {consumesHarvest ? "Bénéfice net" : "Marge nette"}
          </p>
          {hasPrice ? (
            <p className={`mt-1 font-display text-[2rem] font-bold leading-none tabular-nums sm:text-4xl ${(consumesHarvest ? cycle.profitMax : production.profit) >= 0 ? "text-gold-light" : "text-blood-light"}`}>
              {consumesHarvest ? range(cycle.profitMin, cycle.profitMax) : formatPoints(production.profit)}
              <span className="ml-1.5 align-baseline text-sm font-normal tracking-normal text-parchment-dim">écus</span>
            </p>
          ) : (
            <p className="mt-1 font-display text-[2rem] font-bold leading-none text-parchment-dim sm:text-4xl">
              —
            </p>
          )}
          <p className="mt-2 text-[0.6875rem] leading-snug text-parchment-dim">
            {consumesHarvest
              ? `${range(cycle.outputMin, cycle.outputMax)} ${cycle.outputMax > 1 ? "unités produites" : "unité produite"} · ${cycle.pots} pot${cycle.pots > 1 ? "s" : ""}`
              : `${formatPoints(production.outputQty)} unité${production.outputQty > 1 ? "s" : ""} · ${formatPoints(production.batch)} fabrication${production.batch > 1 ? "s" : ""}`}
          </p>
          {hasPrice ? null : (
            <p className="mt-2 border-l-2 border-gold/40 pl-2 text-[0.6875rem] leading-snug text-parchment-dim">
              Indiquez un prix de vente pour voir la marge.
            </p>
          )}

          <dl className="mt-3 grid grid-cols-2 gap-2">
            {consumesHarvest ? (
              <>
                <Stat label="Recettes" value={hasPrice ? range(cycle.revenueMin, cycle.revenueMax) : "—"} />
                <Stat label="Coûts" value={formatPoints(cycle.potCost + cycle.otherCost)} />
                <Stat label="Par heure (max)" value={hasPrice ? formatPoints(cycle.profitPerHour) : "—"} />
                <Stat label="Fabrications" value={range(cycle.batchMin, cycle.batchMax)} />
              </>
            ) : (
              <>
                <Stat label="Recettes" value={hasPrice ? formatPoints(production.revenue) : "—"} />
                <Stat label="Coûts" value={formatPoints(production.ingredientCost)} />
                <Stat label="Par heure" value={hasPrice ? formatPoints(production.profitPerHour) : "—"} />
                <Stat label="Par unité" value={hasPrice ? formatPoints(production.profitPerUnit) : "—"} />
              </>
            )}
          </dl>
        </div>

        <div className="mt-5 border-t border-gold/15 pt-4">
          <p className="label-caps">Coûts</p>
          <dl className="mt-2 space-y-1.5">
            {consumesHarvest ? (
              <>
                <Line label={`${cycle.pots} × ${formatPoints(money(potPriceStr))}  -  Pots de culture`} value={cycle.potCost} />
                {boughtIngredients.map((ingredient) => (
                  <Line
                    key={ingredient.key}
                    label={`${formatPoints(ingredient.qty * cycle.batchMax)} × ${formatPoints(money(prices[ingredient.key] ?? ""))}  -  ${ingredient.label}`}
                    value={ingredient.qty * cycle.batchMax * money(prices[ingredient.key] ?? "")}
                  />
                ))}
                <Total label="Total coûts" value={cycle.potCost + cycle.otherCost} />
              </>
            ) : (
              <>
                {production.lines.map((line) => (
                  <Line key={line.key} label={`${formatPoints(line.qty)} × ${formatPoints(line.unitPrice)}  -  ${line.label}`} value={line.cost} />
                ))}
                <Total label="Total coûts" value={production.ingredientCost} />
              </>
            )}
          </dl>
          {boughtIngredients.length > 0 && !hasMaterialPrice ? (
            <p className="mt-2 text-[0.625rem] leading-snug text-parchment-dim/60">
              Prix des matières à 0 : renseignez-les pour un coût exact.
            </p>
          ) : null}
        </div>

        <div className="mt-5 border-t border-gold/15 pt-4">
          <p className="label-caps">{consumesHarvest ? "Le cycle" : "La fabrication"}</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
            {consumesHarvest ? (
              <>
                <Stat label="Pousse" value={formatHours(cycle.growthHours)} />
                <Stat label="Fabrication" value={formatHours(cycle.craftHours)} />
                <Stat label="Total" value={formatHours(cycle.totalHours)} />
                <Stat label="Unités" value={range(cycle.outputMin, cycle.outputMax)} />
                <Stat label="XP gagnée" value={formatPoints(cycle.xp)} />
                <Stat label="PE dépensée" value={formatPoints(cycle.energy)} />
              </>
            ) : (
              <>
                <Stat label="Durée totale" value={formatHours(production.totalHours)} />
                <Stat label="Durée / fabrication" value={formatHours(production.hoursPerBatch)} />
                <Stat label="Réduction" value={`${formatPoints(Math.round(production.reduction * 1000) / 10)} %`} />
                <Stat label="Unités" value={formatPoints(production.outputQty)} />
                <Stat label="XP gagnée" value={formatPoints(production.xp)} />
                <Stat label="PE dépensée" value={formatPoints(production.energy)} />
              </>
            )}
          </dl>
        </div>

        {consumesHarvest ? (
          <p className="mt-4 text-[0.625rem] leading-snug text-parchment-dim/70">
            Récolte {range(cycle.harvestMin, cycle.harvestMax)} → {range(cycle.batchMin, cycle.batchMax)} fabrication{cycle.batchMax > 1 ? "s" : ""} → {range(cycle.outputMin, cycle.outputMax)} unités. Coûts calculés sur la récolte maximale ; le bénéfice couvre le rendement minimal et maximal.
          </p>
        ) : null}

        {hasPrice && (consumesHarvest ? cycle.profitMin : production.profit) < 0 ? (
          <p className="mt-4 border-l-2 border-blood bg-blood/10 px-2.5 py-1.5 text-[0.6875rem] leading-snug text-blood-light">
            {consumesHarvest
              ? "Bénéfice négatif au rendement minimal : ajustez le prix de vente ou réduisez les matières."
              : "Marge négative : ajustez le prix de vente ou réduisez le coût des matières."}
          </p>
        ) : null}
      </aside>
    </div>
  );
}
