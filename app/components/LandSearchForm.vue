<script setup lang="ts">
import { landTypes } from '~~/shared/farmland'

import { regionOptions } from '~~/shared/regions'

defineProps<{ values?: Record<string, unknown> }>()
</script>

<template>
  <form
    action="/search"
    method="get"
    class="land-form"
  >
    <label>지역
      <select
        name="region"
        aria-label="지역"
      >
        <option value="">전국</option>
        <optgroup
          v-for="province in regionOptions"
          :key="province.code"
          :label="province.name"
        >
          <option
            :value="province.code"
            :selected="province.code === values?.region"
          >{{ province.name }} 전체</option>
          <option
            v-for="[code, name] in province.districts"
            :key="code"
            :value="code"
            :selected="code === values?.region"
          >{{ name }}</option>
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
    <button
      class="action primary"
      type="submit"
    >
      농지 검색
    </button>
  </form>
</template>
