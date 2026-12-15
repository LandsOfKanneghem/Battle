// Shared lines at the bottom of item tooltips in Battle and MapEditor.
window.appendEquipmentDetails = function(tooltip, item, hero) {
  if (!item) return;
  const rules = window.HeroSkillRules;
  const penalty = item.attack && rules.proficiencyDescription(hero, item.weaponType);
  const skill = window.HeroSkills.BY_ID[rules.equipmentSkill(item)]?.name;
  if (skill && !penalty) {
    const row = document.createElement('p');
    row.textContent = `${rules.requiresEquipmentSkill(item) ? 'Требуется' : 'Навык'}: ${skill}`;
    tooltip.append(row);
  }
  if (item.requiredStr !== undefined) {
    const row = document.createElement('p');
    const sfc = document.createElement('span'), requirement = document.createElement('span');
    sfc.textContent = `SFC: ${item.spellFailure}%`;
    requirement.textContent = `[требуется ${item.requiredStr} STR]`;
    if (rules.meetsStrength(hero, item)) {
      sfc.style.color = '#aaa';
      requirement.style.color = '#4ade80';
    }
    row.append(sfc, ' ', requirement);
    tooltip.append(row);
  }
  if (penalty) {
    const row = document.createElement('p');
    row.style.color = '#ff6464';
    row.textContent = `Штраф: ${penalty} (требуется навык ${skill})`;
    tooltip.append(row);
  }
};
