export function resolveEnemyBattleImagePath(unit: any) {
  const explicitImagePath = String(
    unit?.image_path ??
      unit?.imagePath ??
      unit?.boss_image_path ??
      unit?.bossImagePath ??
      unit?.portrait_path ??
      unit?.portraitPath ??
      unit?.image ??
      unit?.avatar ??
      '',
  ).trim()
  if (explicitImagePath) {
    return explicitImagePath
  }

  const portrait = String(
    unit?.portrait ??
      unit?.boss_portrait ??
      unit?.bossPortrait ??
      unit?.portrait_id ??
      unit?.portraitId ??
      '',
  ).trim()
  if (!portrait) {
    return ''
  }

  if (portrait.includes('/') || /\.(png|jpe?g|webp|gif)$/i.test(portrait)) {
    return portrait
  }

  return `enemies/${portrait}.png`
}
