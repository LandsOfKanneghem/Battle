// Shared lines at the bottom of item tooltips in Battle and MapEditor.
window.appendEquipmentDetails = function(tooltip, item, hero) {
  if (!item) return;
  const rules = window.HeroSkillRules;
  const penalty = item.attack && rules.proficiencyDescription(hero, item.weaponType);
  const skill = window.HeroSkills.BY_ID[rules.equipmentSkill(item)]?.name;
  function addPenalty(effect, requirement) {
    const row = document.createElement('p');
    row.style.color = '#ff6464';
    row.textContent = `Штраф: ${effect} (требуется ${requirement})`;
    tooltip.append(row);
  }
  if (skill && !penalty) {
    const row = document.createElement('p');
    row.textContent = `${rules.requiresEquipmentSkill(item) ? 'Требуется' : 'Навык'}: ${skill}`;
    tooltip.append(row);
  }
  const shield = item.equipmentType === 'shield';
  const enoughStrength = rules.meetsStrength(hero, item);
  if (item.requiredStr !== undefined && (!shield || enoughStrength)) {
    const row = document.createElement('p');
    const sfc = document.createElement('span'), requirement = document.createElement('span');
    sfc.textContent = `SFC: ${item.spellFailure}%`;
    requirement.textContent = `[требуется ${item.requiredStr} STR]`;
    if (enoughStrength) {
      sfc.style.color = '#aaa';
      requirement.style.color = '#4ade80';
    }
    row.append(sfc, ' ', requirement);
    tooltip.append(row);
  }
  if (shield) {
    const strength = `${item.requiredStr} STR`;
    if (!rules.hasRank(hero, 'shield', 2) || !enoughStrength) {
      addPenalty('Нельзя блокировать удары', `навык ${window.HeroSkills.BY_ID['shield-2'].name} и ${strength}`);
    }
    if (!enoughStrength && item.spellFailure) addPenalty(`+${item.spellFailure}% SFC`, strength);
  }
  if (penalty) addPenalty(penalty, `навык ${skill}`);
};
