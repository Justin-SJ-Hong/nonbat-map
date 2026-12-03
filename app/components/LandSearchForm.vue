<script setup lang="ts">
import { landTypes, propertyTypes, statusOptions } from '~~/shared/farmland'
import { provinces, regionOptions } from '~~/shared/regions'

const props = defineProps<{ values?: Record<string, unknown> }>()
const initialRegion = typeof props.values?.region === 'string' ? props.values.region : ''
const initialProvince = typeof props.values?.province === 'string' ? props.values.province : initialRegion.slice(0, 2)
const province = ref(Object.hasOwn(provinces, initialProvince) ? initialProvince : '')
const district = ref(initialRegion.length === 5 ? initialRegion : '')
const hydrated = ref(false)
// Keep all districts available for standard GET forms without JavaScript.
const districtGroups = computed(() => hydrated.value
  ? regionOptions.filter(option => option.code === province.value)
  : regionOptions)
onMounted(() => {
  hydrated.value = true
})
</script>

<template>
  <form
    action="/search"
    method="get"
    class="land-form"
  >
    <label>시도
      <select
        v-model="province"
        name="province"
        aria-label="시도"
        @change="district = ''"
      >
        <option value="">전국</option>
        <option
          v-for="option in regionOptions"
          :key="option.code"
          :value="option.code"
        >{{ option.name }}</option>
      </select>
    </label>
    <label>시군구
      <select
        v-model="district"
        name="region"
        aria-label="시군구"
        :disabled="hydrated && !province"
      >
        <option value="">{{ province ? '시군구 전체' : '시도를 선택하세요' }}</option>
        <optgroup
          v-for="option in districtGroups"
          :key="option.code"
          :label="option.name"
        >
          <option
            v-for="[code, name] in option.districts"
            :key="code"
            :value="code"
          >{{ name === option.name ? name : name.slice(option.name.length).trim() }}</option>
        </optgroup>
      </select>
    </label>
    <label>최대 예산 (만 원)
      <input
        type="number"
        inputmode="numeric"
        min="0"
        max="999999999"
        name="budget"
        placeholder="예산 제한 없음"
        :value="values?.budget"
      >
    </label>
    <label>지목
      <select
        name="land"
        aria-label="지목"
      >
        <option value="">전체</option>
        <option
          v-for="type in landTypes"
          :key="type"
          :selected="type === values?.land"
        >{{ type }}</option>
      </select>
    </label>
    <label>재산 유형
      <select name="propertyType">
        <option value="">전체</option>
        <option
          v-for="(name, code) in propertyTypes"
          :key="code"
          :value="code"
          :selected="code === values?.propertyType"
        >{{ name }}</option>
      </select>
    </label>
    <label>입찰 상태
      <select
        name="status"
        aria-label="입찰 상태"
      >
        <option
          v-for="(name, key) in statusOptions"
          :key="key"
          :value="key"
          :selected="key === (values?.status || 'active')"
        >{{ name }}</option>
      </select>
    </label>
    <label>인구감소지역
      <select name="decline">
        <option value="">전체 지역</option>
        <option
          value="1"
          :selected="values?.decline === '1'"
        >지정 지역만</option>
      </select>
    </label>
    <label>정렬
      <select name="sort">
        <option value="price">최저입찰가 낮은 순</option>
        <option
          value="unitPrice"
          :selected="values?.sort === 'unitPrice'"
        >㎡당 가격 낮은 순</option>
      </select>
    </label>
    <button
      class="action primary"
      type="submit"
    >
      농지 검색
    </button>
  </form>
</template>
