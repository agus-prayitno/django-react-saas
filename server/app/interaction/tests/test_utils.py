import json
from unittest import mock

from django.test import SimpleTestCase
from rest_framework import serializers
from rest_framework.exceptions import ValidationError

from interaction.utils import TaggitSerializer, TagList, TagListSerializerField


class TagListTests(SimpleTestCase):
    def test_str_pretty_prints_sorted_json_by_default(self):
        text = str(TagList(['b', 'a']))
        self.assertEqual(json.loads(text), ['b', 'a'])
        self.assertIn('\n', text)

    def test_str_is_compact_when_pretty_print_is_off(self):
        self.assertEqual(str(TagList(['a', 'b'], pretty_print=False)), '["a", "b"]')

    def test_add_returns_a_tag_list(self):
        result = TagList(['a']) + ['b']
        self.assertIsInstance(result, TagList)
        self.assertEqual(list(result), ['a', 'b'])

    def test_slice_returns_a_tag_list(self):
        result = TagList(['a', 'b', 'c'])[1:]
        self.assertIsInstance(result, TagList)
        self.assertEqual(list(result), ['b', 'c'])

    def test_index_returns_the_tag_itself(self):
        tag = TagList(['alpha', 'beta'])[0]

        self.assertEqual(tag, 'alpha')
        self.assertNotIsInstance(tag, TagList)

    def test_negative_index_returns_the_tag_itself(self):
        self.assertEqual(TagList(['alpha', 'beta'])[-1], 'beta')

    def test_index_out_of_range_still_raises(self):
        with self.assertRaises(IndexError):
            TagList(['alpha'])[3]


class TagListSerializerFieldTests(SimpleTestCase):
    def setUp(self):
        self.field = TagListSerializerField()

    def test_accepts_a_list_of_strings(self):
        self.assertEqual(self.field.to_internal_value(['a', 'b']), ['a', 'b'])

    def test_accepts_a_json_string(self):
        self.assertEqual(self.field.to_internal_value('["a", "b"]'), ['a', 'b'])

    def test_empty_string_means_no_tags(self):
        self.assertEqual(self.field.to_internal_value(''), [])

    def test_rejects_invalid_json(self):
        with self.assertRaises(ValidationError) as ctx:
            self.field.to_internal_value('not json')
        self.assertEqual(ctx.exception.detail[0].code, 'invalid_json')

    def test_rejects_non_list_values(self):
        for value in ({'a': 1}, 5, '5'):
            with self.subTest(value=value):
                with self.assertRaises(ValidationError) as ctx:
                    self.field.to_internal_value(value)
                self.assertEqual(ctx.exception.detail[0].code, 'not_a_list')

    def test_not_a_list_message_names_the_received_type(self):
        with self.assertRaises(ValidationError) as ctx:
            self.field.to_internal_value(5)
        self.assertIn('int', str(ctx.exception.detail[0]))

    def test_rejects_non_string_items(self):
        with self.assertRaises(ValidationError) as ctx:
            self.field.to_internal_value(['a', 1])
        self.assertEqual(ctx.exception.detail[0].code, 'not_a_str')

    def test_rejects_blank_items(self):
        with self.assertRaises(ValidationError):
            self.field.to_internal_value(['a', ''])

    def test_representation_of_a_plain_list_is_a_tag_list(self):
        result = self.field.to_representation(['a', 'b'])
        self.assertIsInstance(result, TagList)
        self.assertEqual(list(result), ['a', 'b'])

    def test_representation_keeps_an_existing_tag_list(self):
        tags = TagList(['a'])
        self.assertIs(self.field.to_representation(tags), tags)

    def test_representation_reads_names_from_a_related_manager(self):
        manager = mock.Mock()
        manager.all.return_value = [mock.Mock(), mock.Mock()]
        manager.all.return_value[0].name = 'x'
        manager.all.return_value[1].name = 'y'
        self.assertEqual(list(self.field.to_representation(manager)), ['x', 'y'])

    def test_representation_applies_order_by_when_set(self):
        field = TagListSerializerField()
        field.order_by = ['name']
        manager = mock.Mock()
        ordered = mock.Mock()
        tag = mock.Mock()
        tag.name = 'z'
        ordered.__iter__ = lambda self_: iter([tag])
        manager.all.return_value.order_by.return_value = ordered
        self.assertEqual(list(field.to_representation(manager)), ['z'])
        manager.all.return_value.order_by.assert_called_once_with('name')

    def test_pretty_print_option_is_passed_to_the_output(self):
        field = TagListSerializerField(pretty_print=False)
        self.assertEqual(str(field.to_representation(['a'])), '["a"]')

    def test_style_keeps_textarea_template_and_merges_custom_style(self):
        field = TagListSerializerField(style={'rows': 3})
        self.assertEqual(field.style['base_template'], 'textarea.html')
        self.assertEqual(field.style['rows'], 3)


class TagSerializer(TaggitSerializer):
    name = serializers.CharField()
    tags = TagListSerializerField()


class TaggitSerializerTests(SimpleTestCase):
    def test_pop_tags_separates_tag_fields_from_other_data(self):
        serializer = TagSerializer()
        tagged, rest = serializer._pop_tags({'name': 'n', 'tags': ['a']})
        self.assertEqual(tagged, {'tags': ['a']})
        self.assertEqual(rest, {'name': 'n'})

    def test_pop_tags_ignores_tag_fields_missing_from_data(self):
        tagged, rest = TagSerializer()._pop_tags({'name': 'n'})
        self.assertEqual(tagged, {})
        self.assertEqual(rest, {'name': 'n'})

    def test_save_tags_sets_each_tag_relation(self):
        obj = mock.Mock()
        result = TagSerializer()._save_tags(obj, {'tags': ['a', 'b']})
        obj.tags.set.assert_called_once_with(['a', 'b'])
        self.assertIs(result, obj)

    def test_create_saves_tags_after_creating_the_object(self):
        obj = mock.Mock()
        with mock.patch.object(serializers.Serializer, 'create', return_value=obj) as create:
            result = TagSerializer().create({'name': 'n', 'tags': ['a']})
        create.assert_called_once_with({'name': 'n'})
        obj.tags.set.assert_called_once_with(['a'])
        self.assertIs(result, obj)

    def test_update_saves_tags_after_updating_the_object(self):
        obj = mock.Mock()
        instance = object()
        with mock.patch.object(serializers.Serializer, 'update', return_value=obj) as update:
            result = TagSerializer().update(instance, {'name': 'n', 'tags': ['a', 'b']})
        update.assert_called_once_with(instance, {'name': 'n'})
        obj.tags.set.assert_called_once_with(['a', 'b'])
        self.assertIs(result, obj)
