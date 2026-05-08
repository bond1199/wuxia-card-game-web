#!/bin/bash

# 移动端适配检查脚本
# 检查所有面板的适配情况

PANELS_DIR="src/ui/panels"
RESPONSIVE_FILE="src/styles/responsive.css"

echo "========================================="
echo "📱 移动端适配检查报告"
echo "========================================="
echo ""

# 检查适配层是否存在
if [ ! -f "$RESPONSIVE_FILE" ]; then
  echo "❌ 错误：适配层文件不存在: $RESPONSIVE_FILE"
  exit 1
fi

echo "✅ 适配层文件存在: $RESPONSIVE_FILE"
echo ""

# 统计信息
total_panels=0
adapted_panels=0
partial_panels=0
unadapted_panels=0

echo "📊 面板适配情况："
echo "-----------------------------------------"

# 检查每个面板
for css_file in "$PANELS_DIR"/*.css; do
  if [ -f "$css_file" ]; then
    panel_name=$(basename "$css_file" .css)
    ((total_panels++))
    
    # 检查是否包含 safe-area-inset
    safe_area_count=$(grep -c "safe-area-inset" "$css_file" 2>/dev/null || echo "0")
    safe_area_count=$(echo "$safe_area_count" | tr -d '\r\n')
    
    # 检查是否包含 @media 查询
    media_count=$(grep -c "@media" "$css_file" 2>/dev/null || echo "0")
    media_count=$(echo "$media_count" | tr -d '\r\n')
    
    # 检查是否使用了 CSS 变量
    var_count=$(grep -c "var(--" "$css_file" 2>/dev/null || echo "0")
    var_count=$(echo "$var_count" | tr -d '\r\n')
    
    # 判断适配程度
    if [ "$safe_area_count" -gt 0 ] && [ "$media_count" -gt 0 ]; then
      echo "✅ $panel_name - 完整适配 (safe-area: $safe_area_count, media: $media_count, vars: $var_count)"
      ((adapted_panels++))
    elif [ "$safe_area_count" -gt 0 ] || [ "$media_count" -gt 0 ]; then
      echo "⚠️  $panel_name - 部分适配 (safe-area: $safe_area_count, media: $media_count, vars: $var_count)"
      ((partial_panels++))
    else
      echo "❌ $panel_name - 未适配 (safe-area: $safe_area_count, media: $media_count, vars: $var_count)"
      ((unadapted_panels++))
    fi
  fi
done

echo ""
echo "========================================="
echo "📈 统计摘要"
echo "========================================="
echo "总面板数: $total_panels"
echo "完整适配: $adapted_panels"
echo "部分适配: $partial_panels"
echo "未适配: $unadapted_panels"
echo ""

# 计算适配率
if [ "$total_panels" -gt 0 ]; then
  adapted_rate=$((adapted_panels * 100 / total_panels))
  partial_rate=$((partial_panels * 100 / total_panels))
  unadapted_rate=$((unadapted_panels * 100 / total_panels))
  
  echo "适配率统计："
  echo "  完整适配率: ${adapted_rate}%"
  echo "  部分适配率: ${partial_rate}%"
  echo "  未适配率: ${unadapted_rate}%"
fi

echo ""
echo "========================================="
echo "🔍 详细检查项"
echo "========================================="

# 检查全局样式是否引入适配层
if grep -q "responsive.css" "src/styles/global.css" 2>/dev/null; then
  echo "✅ 全局样式已引入适配层"
else
  echo "❌ 全局样式未引入适配层"
fi

# 检查是否有使用硬编码尺寸
echo ""
echo "⚠️  硬编码尺寸检查（可能需要优化）："
for css_file in "$PANELS_DIR"/*.css; do
  if [ -f "$css_file" ]; then
    panel_name=$(basename "$css_file" .css)
    
    # 检查硬编码的 padding/margin（不含 clamp 或 var）
    hardcoded=$(grep -E "(padding|margin):[[:space:]]*[0-9]+px" "$css_file" 2>/dev/null | grep -v "clamp" | grep -v "var(--" | wc -l)
    
    if [ "$hardcoded" -gt 0 ]; then
      echo "  $panel_name: 发现 $hardcoded 处硬编码间距"
    fi
  fi
done

echo ""
echo "========================================="
echo "✨ 检查完成"
echo "========================================="
