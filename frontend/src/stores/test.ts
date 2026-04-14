/** src/stores/test.ts
 *
 */

const initState = () => ({});

export const useTestStore = defineStore("test", () => {
  const testApi = useTestApi();

  const state = reactive(initState());

  const panic = async () => await testApi.panic();
  const notFound = async () => await testApi.notFound();

  return {
    state,
    panic,
    notFound,
  };
});
